"""Dashboard real + Keycloak local + núcleo Rust, com dados exclusivamente sintéticos.

Precondições: Docker/serviços postgres, keycloak e rabbitmq do argos-infra ativos;
JAR atualizado da API, protocol_probe compilado e Playwright/Edge instalados.
Cria banco, vhost e identidade AMQP próprios. Não apaga recursos existentes.
Deixa API e Vite em execução para revisão. Tokens/senhas ficam só em memória.
"""

import argparse
from datetime import datetime, timedelta, timezone
import importlib.util
import json
import os
from pathlib import Path
import re
import secrets
import socket
import subprocess
import sys
import tempfile
import time
import traceback

import requests
from playwright.sync_api import expect, sync_playwright


DASHBOARD = Path(__file__).resolve().parents[2]
INFRA = Path(os.environ.get('ARGOS_E2E_INFRA_ROOT', DASHBOARD.parent))
CLIENT = INFRA / 'argos-client'
BACKEND = Path(os.environ.get('ARGOS_E2E_BACKEND_ROOT', INFRA / 'argos-backend'))
sys.path.insert(0, str(CLIENT / 'tests/t24'))
spec = importlib.util.spec_from_file_location('native_probe_support', CLIENT / 'tests/t24/run_real_api.py')
support = importlib.util.module_from_spec(spec)
spec.loader.exec_module(support)
HTTP = requests.Session()
HTTP.trust_env = False


class CheckFailed(AssertionError):
    """Falha com mensagem controlada, sem dados privados de ferramentas externas."""


def require(condition, message):
    if not condition:
        raise CheckFailed(message)


def settings():
    values = {}
    for line in (INFRA / '.env').read_text(encoding='utf-8-sig').splitlines():
        if line.strip() and not line.lstrip().startswith('#') and '=' in line:
            key, value = line.split('=', 1)
            values[key.strip()] = value.strip().strip('"').strip("'")
    return values


def command(args, *, input=None):
    result = subprocess.run(args, cwd=INFRA, input=input, text=True, capture_output=True,
                            creationflags=0x08000000 if os.name == 'nt' else 0)
    require(result.returncode == 0, 'Comando de preparação falhou; detalhes privados omitidos')
    return result.stdout.strip()


def wait_url(url, timeout=150):
    until = time.monotonic() + timeout
    while time.monotonic() < until:
        try:
            if HTTP.get(url, timeout=4).status_code == 200:
                return
        except requests.RequestException:
            pass
        time.sleep(1)
    raise AssertionError('Serviço local não ficou pronto: ' + url.split('?')[0])


def launch(args, cwd, env, output, name):
    # Somente os logs do servidor; nenhum argumento contém credencial.
    with (output / (name + '.out.log')).open('w', encoding='utf-8') as out, \
         (output / (name + '.err.log')).open('w', encoding='utf-8') as err:
        return subprocess.Popen(args, cwd=cwd, env=env, stdin=subprocess.DEVNULL,
                                stdout=out, stderr=err,
                                creationflags=0x08000000 if os.name == 'nt' else 0)


def prepare(values, output, replace_vite):
    with socket.socket() as connection:
        require(connection.connect_ex(('127.0.0.1', 8080)) != 0,
                'A porta 8080 já está ocupada; não substituir uma API existente')
    if not replace_vite:
        with socket.socket() as connection:
            require(connection.connect_ex(('127.0.0.1', 5173)) != 0,
                    'Identifique explicitamente o PID do Vite a substituir')
    tag = 'argos_ui_' + secrets.token_hex(5)
    db_user = values['POSTGRES_USER']
    command(['docker', 'compose', 'exec', '-T', 'postgres', 'psql', '-v', 'ON_ERROR_STOP=1',
             '-U', db_user, '-d', 'postgres'], input='CREATE DATABASE ' + tag + ';\n')
    broker = 'http://127.0.0.1:' + values.get('RABBITMQ_MANAGEMENT_PORT', '15672')
    admin = (values['RABBITMQ_DEFAULT_USER'], values['RABBITMQ_DEFAULT_PASS'])
    until = time.monotonic() + 90
    while True:
        try:
            if HTTP.get(broker + '/api/overview', auth=admin, timeout=4).status_code == 200:
                break
        except requests.RequestException:
            pass
        require(time.monotonic() < until, 'Gerência local do broker indisponível')
        time.sleep(1)
    amqp_password = secrets.token_urlsafe(32)

    def management(method, path, body):
        response = HTTP.request(method, broker + path, auth=admin, json=body, timeout=15)
        require(response.status_code in (200, 201, 204), 'Preparação AMQP isolada recusada')

    management('PUT', '/api/vhosts/' + tag, {})
    management('PUT', '/api/users/' + tag, {'password': amqp_password, 'tags': ''})
    management('PUT', '/api/permissions/' + tag + '/' + tag,
               {'configure': '^$', 'write': r'^argos\.api$',
                'read': r'^(api\.eventos\.processar|api\.evidencias\.recebidas|api\.relatorios\.concluidos)$'})
    topology = json.loads((INFRA / 'rabbitmq/definitions.json').read_text(encoding='utf-8'))
    topology = {key: [{**item, 'vhost': tag} for item in topology.get(key, [])]
                for key in ('exchanges', 'queues', 'bindings', 'policies')}
    management('POST', '/api/definitions/' + tag, topology)

    env = os.environ.copy()
    env.update(SERVER_ADDRESS='127.0.0.1',
               DB_HOST='127.0.0.1', DB_PORT=values.get('POSTGRES_PORT', '5432'), DB_NAME=tag,
               DB_USERNAME=db_user, DB_PASSWORD=values['POSTGRES_PASSWORD'],
               KEYCLOAK_ISSUER_URI='http://localhost:8081/realms/argos-dev',
               RABBITMQ_HOST='127.0.0.1', RABBITMQ_PORT=values.get('RABBITMQ_PORT', '5672'),
               RABBITMQ_API_USER=tag, RABBITMQ_API_PASSWORD=amqp_password,
               SPRING_RABBITMQ_VIRTUAL_HOST=tag,
               ARGOS_RETENTION_ENABLED='false', ARGOS_EVIDENCE_PENDING_CHECK_ENABLED='false')
    require(bool(os.environ.get('JAVA_HOME')), 'Configure JAVA_HOME para o JDK 21')
    java_home = Path(os.environ['JAVA_HOME'])
    java = java_home / 'bin/java.exe'
    require(java.is_file(), 'Configure JAVA_HOME para o JDK 21')
    jar = Path(os.environ.get('ARGOS_E2E_API_JAR',
                             BACKEND / 'application/target/application-0.0.1-SNAPSHOT.jar'))
    require(jar.is_file(), 'Compile o JAR atualizado antes do ensaio')
    api = launch([str(java), '-jar', str(jar), '--spring.profiles.active=local'],
                 BACKEND, env, output, 'api')
    wait_url('http://127.0.0.1:8080/actuator/health')
    require(api.poll() is None, 'A API do ensaio encerrou durante a preparação')

    # Só encerra o Vite explicitamente identificado pelo chamador, criado nesta tarefa.
    if replace_vite:
        command(['powershell', '-NoProfile', '-Command',
            f"$p=Get-CimInstance Win32_Process -Filter 'ProcessId = {replace_vite}'; "
            "if (!$p -or $p.Name -ne 'node.exe' -or $p.CommandLine -notmatch 'vite/bin/vite.js') "
            "{exit 2}; Stop-Process -Id " + str(replace_vite)])
    vite_env = os.environ.copy()
    vite_env.update(VITE_DATA_SOURCE='api', VITE_API_BASE_URL='http://127.0.0.1:8080',
                    VITE_KEYCLOAK_URL='http://localhost:8081', VITE_KEYCLOAK_REALM='argos-dev',
                    VITE_KEYCLOAK_CLIENT_ID='argos-dashboard')
    node = command(['powershell', '-NoProfile', '-Command', '(Get-Command node.exe).Source'])
    vite = launch([node, 'node_modules/vite/bin/vite.js', '--host', '127.0.0.1',
                   '--port', '5173', '--strictPort'], DASHBOARD, vite_env, output, 'dashboard')
    wait_url('http://localhost:5173')
    require(vite.poll() is None, 'O Vite do ensaio encerrou durante a preparação')
    manifest = {'database': tag, 'vhost': tag, 'api_pid': api.pid, 'vite_pid': vite.pid,
                'api': 'http://127.0.0.1:8080', 'dashboard': 'http://localhost:5173'}
    (output / 'services.json').write_text(json.dumps(manifest, indent=2), encoding='utf-8')
    return manifest


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--replace-vite-pid', type=int)
    parser.add_argument('--reuse-services', action='store_true')
    parser.add_argument('--output', type=Path)
    args = parser.parse_args()
    output = args.output or Path(tempfile.mkdtemp(prefix='argos-ui-e2e-'))
    output.mkdir(parents=True, exist_ok=True)
    rows, probes = [], []

    def emit(name, **detail):
        row = {'test': name, 'status': 'PASS', **detail}
        rows.append(row)
        (output / 'results.json').write_text(json.dumps(rows, ensure_ascii=False, indent=2), encoding='utf-8')
        print(json.dumps(row, ensure_ascii=True), flush=True)

    values = settings()
    manifest = (json.loads((output / 'services.json').read_text(encoding='utf-8'))
                if args.reuse_services else prepare(values, output, args.replace_vite_pid))
    if args.reuse_services:
        for port, key in ((8080, 'api_pid'), (5173, 'vite_pid')):
            pid = command(['powershell', '-NoProfile', '-Command',
                f'Get-NetTCPConnection -State Listen -LocalPort {port} | Select-Object -First 1 -ExpandProperty OwningProcess'])
            require(pid == str(manifest[key]), 'O serviço ativo não corresponde ao manifesto do ensaio')
    wait_url(manifest['api'] + '/actuator/health')
    wait_url(manifest['dashboard'])
    emit('servicos-reais-isolados', **manifest)
    password = values['ARGOS_DEV_PASSWORD']
    participant_token = support.login('http://localhost:8081', 'participante-1', password)
    probe_path = CLIENT / 'target/debug/examples/protocol_probe.exe'
    require(probe_path.is_file(), 'Compile protocol_probe antes do ensaio')
    api_base = manifest['api'] + '/api/v1'

    def api(method, path, token, body=None, expected=200):
        response = HTTP.request(method, api_base + path, json=body,
                                headers={'Authorization': 'Bearer ' + token}, timeout=20)
        require(response.status_code == expected,
                f'API recusou {method} {path.split("?")[0]}: HTTP {response.status_code}, esperado {expected}')
        return response.json() if response.content else None

    def client(directory):
        probe = support.Probe(probe_path, manifest['api'], output / directory, participant_token)
        probes.append(probe)
        return probe

    def status(probe, wanted):
        until = time.monotonic() + 20
        while time.monotonic() < until:
            probe.call('heartbeat', expected=None)
            view = probe.call('view')
            if view['status'] in wanted:
                return view
            time.sleep(.25)
        raise AssertionError('Estado do núcleo Rust não convergiu para ' + repr(wanted))

    def blocked(probe):
        before = probe.call('view')['pending']
        probe.call('record', expected=False, type='window_focus_changed',
                   data={'window_title': 'SYNTHETIC BLOCKED'})
        require(probe.call('view')['pending'] == before, 'Coleta não autorizada entrou na fila')

    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(channel='msedge', headless=True)
        try:
            def login(username, path='/sessoes'):
                context = browser.new_context(viewport={'width': 1440, 'height': 1100}, locale='pt-BR')
                page = context.new_page()
                page.set_default_timeout(25000)
                page.goto('http://localhost:5173' + path)
                page.wait_for_url(re.compile(r'.*/realms/argos-dev/.*'))
                if not page.locator('#username').is_visible():
                    page.get_by_text('Entrar com email e senha', exact=True).click()
                page.locator('#username').fill(username)
                page.locator('#password').fill(password)
                page.locator('#kc-form-login [type=submit]').click()
                page.wait_for_url(re.compile(r'http://localhost:5173/.*'))
                expect(page.get_by_role('heading', name='Minhas sessões')).to_be_visible()
                token = page.evaluate("async()=> (await import('/src/features/auth/session.ts')).session.accessToken()")
                require(bool(token), 'Login da dashboard não entregou token')
                return context, page, token

            owner_context, page, teacher = login('professor-a')
            emit('login-real-pkce-professor-e-client', authentication_bypass=False)
            title = 'E2E ingresso e retirada ' + datetime.now().strftime('%H%M%S')
            page.get_by_label('Título da avaliação').fill(title)
            page.get_by_label('Turma', exact=True).fill('E2E-SINTETICO')
            deadline = datetime.now().astimezone() + timedelta(minutes=50)
            page.get_by_label('Horário-limite', exact=True).fill(deadline.strftime('%H:%M'))
            page.get_by_label('Preset', exact=True).select_option(index=1)
            with page.expect_response(lambda r: r.request.method == 'POST' and r.url.endswith('/api/v1/sessions')) as created:
                page.get_by_role('button', name='Criar sessão e gerar código').click()
            require(created.value.status == 201, 'Criação pela dashboard falhou')
            session = created.value.json()
            sid = session['id']
            teacher_id = session['teacher']['id']
            page.get_by_role('link', name='Abrir sala de espera', exact=True).click()
            page.get_by_role('button', name='Iniciar sessão com 0 alunos').click()
            expect(page.get_by_text(re.compile(r'Sala de espera · Em andamento'))).to_be_visible()
            page.get_by_role('link', name='Acompanhar ao vivo', exact=True).click()
            live = 'http://localhost:5173/sessoes/' + sid + '/ao-vivo'
            expect(page.locator('.live-connection-state[data-connected="true"]')).to_be_visible()
            require(page.locator('.live-demo').count() == 0, 'Tela ainda usa mock')
            emit('criar-iniciar-e-abrir-ao-vivo-pela-dashboard-api', session_id=sid)

            first = client('machine-a')
            request = support.enrollment(session['code'])
            request.update(hostname='E2E-PC-A', initial_state={
                'programs': [{'name': 'SyntheticEditor.exe'}], 'browser_extensions': [],
                'vscode_extensions': [], 'monitors': [], 'network': {'interfaces': []},
                'proxy': {'enabled': False}})
            enrolled = first.call('enroll', request=request)['enrollment']
            pid = enrolled['participation_id']
            path = '/participations/' + pid
            status(first, {'Waiting'})
            blocked(first)
            requests_panel = page.get_by_role('region', name='Pedidos de ingresso')
            approve = requests_panel.get_by_role('button', name=re.compile(r'^Aprovar '))
            expect(approve).to_be_enabled()
            expect(requests_panel.get_by_text('Ingresso tardio', exact=True)).to_be_visible()
            expect(requests_panel.get_by_text('E2E-PC-A', exact=True)).to_be_visible()
            page.screenshot(path=str(output / '01-pedido-desktop.png'), full_page=True)
            page.set_viewport_size({'width': 390, 'height': 844})
            require(page.evaluate('document.documentElement.scrollWidth <= innerWidth'), 'Página móvel transborda')
            page.screenshot(path=str(output / '02-pedido-mobile.png'), full_page=True)
            page.set_viewport_size({'width': 1440, 'height': 1100})
            emit('ingresso-tardio-por-sse-sem-coleta-antes-da-aprovacao', desktop=True, mobile_390=True)
            approve.click()
            status(first, {'Monitoring'})
            expect(requests_panel.get_by_text('Nenhum pedido aguardando aprovação.')).to_be_visible()

            def record(probe, marker):
                result = probe.call('record', type='window_focus_changed', data={'window_title': marker})
                probe.call('flush')
                until = time.monotonic() + 20
                while time.monotonic() < until:
                    events = api('GET', f'/sessions/{sid}/events?size=200', teacher)['items']
                    if any(row['id'] == result['id'] for row in events):
                        break
                    time.sleep(.2)
                else:
                    raise AssertionError('Evento Rust não chegou à API pelo broker')
                expect(page.locator('.live-event').filter(has_text=marker)).to_be_visible()

            record(first, 'SYNTHETIC BEFORE REMOVAL')
            emit('aprovacao-ui-libera-nucleo-rust-evento-assinado-broker-api-e-sse')
            first.close()
            first = client('machine-a')
            resumed = status(first, {'Monitoring'})
            require(resumed['connection_id'] == enrolled['connection_id'], 'Retorno trocou a conexão')
            expect(requests_panel.get_by_text('Nenhum pedido aguardando aprovação.')).to_be_visible()
            emit('reinicio-do-client-mesmo-computador-sem-nova-aprovacao')

            coord_context, coord_page, coordinator = login('coordenador')
            coord_page.goto(live)
            expect(coord_page.get_by_role('heading', name=title, exact=True)).to_be_visible()
            expect(coord_page.locator('.live-connection-state[data-connected="true"]')).to_be_visible()
            require(coord_page.locator('.live-remove').count() == 0, 'Coordenador recebeu ação de retirada')
            api('POST', path + '/remove', coordinator, expected=403)
            other_context, other_page, other_teacher = login('professor-b')
            api('POST', path + '/remove', other_teacher, expected=403)
            other_page.goto(live)
            expect(other_page.get_by_text('Você não tem acesso a esta sessão.')).to_be_visible()
            emit('permissoes-reais-coordenador-consulta-outro-professor-403')

            def remove():
                page.get_by_role('button', name=re.compile(r'^Retirar .* da sessão$')).click()
                expect(page.get_by_role('heading', name='Retirar aluno da sessão?')).to_be_focused()
                page.get_by_role('button', name='Cancelar retirada').click()
                require(api('GET', f'/sessions/{sid}/participations', teacher)[0]['status'] == 'approved',
                        'Cancelar retirou o participante')
                page.get_by_role('button', name=re.compile(r'^Retirar .* da sessão$')).click()
                page.screenshot(path=str(output / '03-confirmacao-retirada.png'), full_page=True)
                with page.expect_response(lambda r: r.request.method == 'POST' and r.url.endswith(path + '/remove')) as response:
                    page.get_by_role('button', name='Confirmar retirada').click()
                require(response.value.status == 200, 'Retirada pela dashboard falhou')
                expect(page.get_by_text('Aluno retirado da sessão.', exact=True)).to_be_visible()

            remove()
            status(first, {'Finished'})
            blocked(first)
            api('POST', path + '/remove', teacher, expected=409)
            heartbeat = api('POST', '/connections/' + enrolled['connection_id'] + '/heartbeat', participant_token,
                            {'last_sequence': 1, 'blacklist_version': 0, 'has_credentials': False})
            require(heartbeat['participation_status'] == 'ended' and not heartbeat.get('hmac_key')
                    and not heartbeat.get('proof_token'), 'Retirada preservou autorização de coleta')
            emit('retirada-ui-cancela-confirma-rust-para-fila-bloqueada-heartbeat-sem-credenciais')

            reopened = first.call('enroll', request=request)['enrollment']
            require(reopened['participation_id'] == pid and reopened['status'] == 'pending', 'Novo ingresso inválido')
            status(first, {'Waiting'})
            blocked(first)
            requests_panel.get_by_role('button', name=re.compile(r'^Recusar ')).click()
            status(first, {'Rejected'})
            blocked(first)
            first.call('enroll', request=request)
            requests_panel.get_by_role('button', name=re.compile(r'^Aprovar ')).click()
            status(first, {'Monitoring'})
            record(first, 'SYNTHETIC AFTER READMISSION')
            emit('novo-ingresso-mesma-participacao-recusa-novo-pedido-aprovacao-e-coleta')

            second = client('machine-b')
            request_b = support.enrollment(session['code'])
            request_b['hostname'] = 'E2E-PC-B'
            switched = second.call('enroll', request=request_b)['enrollment']
            status(second, {'Waiting'})
            blocked(second)
            status(first, {'Monitoring'})
            switches = page.get_by_role('region', name='Pedidos de troca de computador')
            switches.get_by_role('button', name='Autorizar troca para E2E-PC-B').click()
            switches.get_by_role('button', name='Confirmar autorização').click()
            status(first, {'Replaced'})
            blocked(first)
            status(second, {'Monitoring'})
            emit('troca-computador-ui-autoriza-novo-client-revoga-antigo')

            third = client('machine-c')
            request_c = support.enrollment(session['code'])
            request_c['hostname'] = 'E2E-PC-C'
            third.call('enroll', request=request_c)
            status(third, {'Waiting'})
            blocked(third)
            expect(switches).to_be_visible()
            remove()
            status(second, {'Replaced', 'Finished'})
            status(third, {'Finished'})
            blocked(second)
            blocked(third)
            participation = api('GET', f'/sessions/{sid}/participations', teacher)[0]
            require(all(row['status'] == 'closed' for row in participation['connections']), 'Conexão permaneceu aberta')
            emit('retirada-encerra-conexao-ativa-e-troca-pendente-todos-clients-bloqueados')

            page.reload()
            expect(page.get_by_role('button', name=re.compile(r'Retirado'))).to_be_visible()
            events = api('GET', f'/sessions/{sid}/events?size=200', teacher)['items']
            removed = [row for row in events if row['type'] == 'participant_removed']
            require(len(removed) == 2, 'Retirada duplicada ou ausente')
            require(all(row['data']['removed_by'] == teacher_id for row in removed), 'Professor incorreto no evento')
            require(not any(row['type'] == 'participant_left' for row in events), 'Retirada foi tratada como saída voluntária')
            audit = api('GET', '/audit?session_id=' + sid + '&action=participation.removed', coordinator)['items']
            require(len(audit) == 2 and all(row['user_id'] == teacher_id for row in audit), 'Auditoria incorreta')
            emit('retirada-persiste-apos-recarga-eventos-e-auditoria-identificam-professor')
            page.screenshot(path=str(output / '04-resultado-retirada.png'), full_page=True)
            page.get_by_role('button', name='Finalizar sessão', exact=True).click()
            page.get_by_role('button', name='Confirmar encerramento').click()
            expect(page.get_by_text('Sessão encerrada.', exact=True)).to_be_visible()
            api('POST', path + '/remove', teacher, expected=409)
            page.goto('http://localhost:5173/sessoes/' + sid + '/historico')
            expect(page.get_by_role('button', name=re.compile(r'Retirado'))).to_be_visible()
            page.screenshot(path=str(output / '05-historico.png'), full_page=True)
            emit('sessao-finalizada-sem-retirada-adicional-historico-preservado')
            manifest.update(session_id=sid, title=title,
                            review_url='http://localhost:5173/sessoes/' + sid + '/historico')
            (output / 'services.json').write_text(json.dumps(manifest, indent=2), encoding='utf-8')
        except Exception as error:
            # Não exportar mensagem Playwright, HTML de login, token ou corpos HTTP.
            line = next((frame.lineno for frame in reversed(traceback.extract_tb(error.__traceback__))
                         if frame.filename == __file__), None)
            if len(rows) >= 2 and page.url.startswith('http://localhost:5173/') and '#' not in page.url:
                page.screenshot(path=str(output / 'failure.png'), full_page=True)
            print(json.dumps({'status': 'FAIL', 'error_type': type(error).__name__, 'line': line,
                              'check': str(error) if isinstance(error, CheckFailed) else None,
                              'completed_checks': len(rows), 'output': str(output)}), flush=True)
            raise SystemExit(1) from None
        finally:
            for probe in probes:
                probe.close()
            browser.close()
    emit('concluido', checks=len(rows), review_url=manifest['review_url'], output=str(output))


if __name__ == '__main__':
    try:
        main()
    except Exception as error:
        print(json.dumps({'status': 'FAIL', 'phase': 'preparacao', 'error_type': type(error).__name__,
                          'check': str(error) if isinstance(error, CheckFailed) else None}), flush=True)
        raise SystemExit(1) from None
