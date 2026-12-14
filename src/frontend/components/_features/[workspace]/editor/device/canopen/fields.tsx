import { useCanopenDraft } from '@root/frontend/hooks/use-canopen-draft'
import { cn } from '@root/frontend/utils/cn'
import { parseEdsInteger } from '@root/middleware/shared/utils/canopen'
import { useEffect, useId, useRef, useState } from 'react'

import { decimalInput } from './decimal-input'
import { hintClassName, inputClassName, labelClassName } from './styles'

/** Marks an expert setting shown in the basic view because it is not at its default. */
const ExpertMark = () => (
  <span
    className='ml-2 rounded bg-neutral-100 px-1.5 py-0.5 text-[10px] font-medium normal-case text-neutral-600 dark:bg-neutral-800 dark:text-neutral-400'
    title='An expert setting, shown because it is not at its default'
  >
    expert
  </span>
)

type FieldHintProps = {
  /** Object the field writes, e.g. "0x1800:05". */
  objectRef?: string
  hint?: string
  /** Shown in amber in place of the hint. */
  warning?: string
}

/** The small line under a field: the object it writes, then the hint or a warning. */
const FieldHint = ({ objectRef, hint, warning }: FieldHintProps) => {
  const text = warning ?? hint
  if (!objectRef && !text) return null
  return (
    <span className={cn(hintClassName, warning && 'text-amber-600 dark:text-amber-400')}>
      {objectRef ? <span className='font-mono'>{objectRef}</span> : null}
      {objectRef && text ? ' · ' : null}
      {text}
    </span>
  )
}

type NumberFieldProps = FieldHintProps & {
  label: string
  value: number
  min: number
  max: number
  /** May return an error message to refuse the value. */
  onCommit: (value: number) => string | null | void
  /** Shows and accepts the value in hexadecimal (0x...); decimal input is accepted too. */
  hex?: boolean
  hexWidth?: number
  disabled?: boolean
  /** Shown disabled, with this reason as its tooltip and in place of the hint. */
  disabledReason?: string | null
  hideLabel?: boolean
  className?: string
}

const formatNumber = (value: number, hex: boolean, width: number): string =>
  hex ? `0x${value.toString(16).toUpperCase().padStart(width, '0')}` : String(value)

/** A number input that commits on blur or Enter, and reverts a value outside `min`..`max`. */
const NumberField = ({
  label,
  value,
  min,
  max,
  onCommit,
  hint,
  objectRef,
  warning,
  hex = false,
  hexWidth = 3,
  disabled,
  disabledReason,
  hideLabel,
  className,
}: NumberFieldProps) => {
  const [text, setText] = useState(formatNumber(value, hex, hexWidth))
  const errorId = useId()
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    setText(formatNumber(value, hex, hexWidth))
    setError(null)
  }, [value, hex, hexWidth])

  const commit = (saving = false) => {
    const parsed = hex ? parseEdsInteger(text.trim()) : decimalInput(text)
    if (parsed === null || parsed < min || parsed > max) {
      setError(
        `Rejected ${text}. Current value: ${value}. Enter a number from ${formatNumber(min, hex, hexWidth)} to ${formatNumber(max, hex, hexWidth)}.`,
      )
      if (saving) return false
      setText(formatNumber(value, hex, hexWidth))
      return
    }
    const refusal = parsed !== value ? onCommit(parsed) : null
    setError(refusal ? `${refusal}\nRejected ${text}. Current value: ${value}.` : null)
    if (refusal && saving) return false
    if (refusal || parsed === value) setText(formatNumber(value, hex, hexWidth))
  }
  const shown = formatNumber(value, hex, hexWidth)
  const draftRef = useCanopenDraft<HTMLInputElement>(commit, text !== shown, () => {
    setText(shown)
    setError(null)
  })

  return (
    <label className={cn('flex flex-col gap-1', className)} title={disabledReason ?? undefined}>
      {hideLabel ? null : <span className={labelClassName}>{label}</span>}
      <input
        type='text'
        inputMode={hex ? 'text' : 'numeric'}
        aria-label={label}
        value={text}
        disabled={disabled || Boolean(disabledReason)}
        onChange={(e) => {
          setError(null)
          setText(e.target.value)
        }}
        aria-describedby={error ? errorId : undefined}
        ref={draftRef}
        onBlur={() => commit()}
        onKeyDown={(e) => {
          if (e.key === 'Enter') commit()
        }}
        className={inputClassName}
      />
      {error ? (
        <span role='alert' id={errorId} className='text-xs text-red-600 dark:text-red-400'>
          <span>{error.split('\n')[0]}</span> {error.split('\n').slice(1).join(' ')}
        </span>
      ) : (
        <FieldHint objectRef={objectRef} hint={disabledReason ?? hint} warning={warning} />
      )}
    </label>
  )
}

type TextFieldProps = {
  label: string
  value: string
  /** Returns an error message to refuse the value, or null to accept it. */
  onCommit: (value: string) => string | null
  hint?: string
  placeholder?: string
  className?: string
  hideLabel?: boolean
  /** Marks the field as an expert setting shown in the basic view. */
  expertTag?: boolean
}

/** A text input that commits on blur or Enter; a refused value reverts and shows why. */
const TextField = ({ label, value, onCommit, hint, placeholder, className, hideLabel, expertTag }: TextFieldProps) => {
  const [text, setText] = useState(value)
  const errorId = useId()
  const [error, setError] = useState<string | null>(null)
  const errorRef = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    setText(value)
    setError(null)
  }, [value])
  useEffect(() => {
    if (error) errorRef.current?.scrollIntoView?.({ block: 'nearest' })
  }, [error])

  const commit = (saving = false) => {
    const next = text.trim()
    if (next === value) {
      setText(value)
      return
    }
    const refusal = onCommit(next)
    setError(refusal)
    if (refusal && saving) return false
    if (refusal) setText(value)
  }
  const draftRef = useCanopenDraft<HTMLInputElement>(commit, text.trim() !== value, () => {
    setText(value)
    setError(null)
  })

  return (
    <label className={cn('flex flex-col gap-1', className)}>
      {hideLabel ? null : (
        <span className={labelClassName}>
          {label}
          {expertTag ? <ExpertMark /> : null}
        </span>
      )}
      <input
        type='text'
        aria-label={label}
        value={text}
        title={text === '' ? undefined : text}
        placeholder={placeholder}
        onChange={(e) => {
          setError(null)
          setText(e.target.value)
        }}
        aria-describedby={error ? errorId : undefined}
        ref={draftRef}
        onBlur={() => commit()}
        onKeyDown={(e) => {
          if (e.key === 'Enter') commit()
        }}
        className={inputClassName}
      />
      {error ? (
        <span role='alert' id={errorId} ref={errorRef} className='text-xs text-red-600 dark:text-red-400'>
          {error}
        </span>
      ) : null}
      {!error && hint ? <span className={hintClassName}>{hint}</span> : null}
    </label>
  )
}

export type SelectOption<T extends string> = {
  value: T
  label: string
  /** Shown disabled, with this reason in the option and its tooltip. */
  disabledReason?: string | null
  /** Tooltip of the option. */
  title?: string
}

type SelectFieldProps<T extends string> = FieldHintProps & {
  label: string
  value: T
  options: ReadonlyArray<SelectOption<T>>
  onChange: (value: T) => void
  disabled?: boolean
  /** Shown disabled, with this reason as its tooltip and in place of the hint. */
  disabledReason?: string | null
  hideLabel?: boolean
  className?: string
  /** Marks the field as an expert setting shown in the basic view. */
  expertTag?: boolean
}

const SelectField = <T extends string>({
  label,
  value,
  options,
  onChange,
  hint,
  objectRef,
  warning,
  disabled,
  disabledReason,
  hideLabel,
  className,
  expertTag,
}: SelectFieldProps<T>) => (
  <label className={cn('flex flex-col gap-1', className)} title={disabledReason ?? undefined}>
    {hideLabel ? null : (
      <span className={labelClassName}>
        {label}
        {expertTag ? <ExpertMark /> : null}
      </span>
    )}
    <select
      aria-label={label}
      value={value}
      disabled={disabled || Boolean(disabledReason)}
      onChange={(e) => {
        const picked = options.find((o) => o.value === e.target.value)
        if (picked) onChange(picked.value)
      }}
      className={inputClassName}
    >
      {options.map((o) => (
        <option key={o.value} value={o.value} disabled={Boolean(o.disabledReason)} title={o.disabledReason ?? o.title}>
          {o.disabledReason ? `${o.label} - ${o.disabledReason}` : o.label}
        </option>
      ))}
    </select>
    <FieldHint objectRef={objectRef} hint={disabledReason ?? hint} warning={warning} />
  </label>
)

type CheckboxFieldProps = {
  label: string
  checked: boolean
  onChange: (checked: boolean) => void
  hint?: string
  disabled?: boolean
  /** Shown disabled, with this reason as its tooltip and in place of the hint. */
  disabledReason?: string | null
  /** In a row of labelled inputs: the box and its label line up with the inputs, not their labels. */
  besideInputs?: boolean
  className?: string
  /** Marks the field as an expert setting shown in the basic view. */
  expertTag?: boolean
}

const CheckboxField = ({
  label,
  checked,
  onChange,
  hint,
  disabled,
  disabledReason,
  besideInputs,
  className,
  expertTag,
}: CheckboxFieldProps) => (
  <label
    className={cn('flex items-start gap-2', besideInputs && 'pt-[26px]', className)}
    title={disabledReason ?? undefined}
  >
    <input
      type='checkbox'
      aria-label={label}
      checked={checked}
      disabled={disabled || Boolean(disabledReason)}
      onChange={(e) => onChange(e.target.checked)}
      className='mt-0.5 h-3.5 w-3.5 accent-brand'
    />
    <span className='flex flex-col'>
      <span className={labelClassName}>
        {label}
        {expertTag ? <ExpertMark /> : null}
      </span>
      {(disabledReason ?? hint) ? <span className={hintClassName}>{disabledReason ?? hint}</span> : null}
    </span>
  </label>
)

export { CheckboxField, ExpertMark, FieldHint, NumberField, SelectField, TextField }
