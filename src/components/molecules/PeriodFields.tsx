export function PeriodFields({ label }: { label: string }) {
  return (
    <fieldset className="t30-period">
      <legend>{label}</legend>
      <label>
        Início
        <input name="from" type="datetime-local" />
      </label>
      <label>
        Fim
        <input name="to" type="datetime-local" />
      </label>
    </fieldset>
  )
}
