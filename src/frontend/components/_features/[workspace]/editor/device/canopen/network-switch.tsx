import { cn } from '@root/frontend/utils/cn'

import { hintClassName, labelClassName } from './styles'

const NETWORK_ON_HINT = 'Starts when the PLC runs'
const NETWORK_OFF_HINT = 'Not sent to the runtime. Nodes, mappings and addresses are kept'

type NetworkSwitchProps = {
  on: boolean
  onChange: (on: boolean) => void
  label?: string
  onHint?: string
  offHint?: string
}

/** Turns the whole network on or off; right-aligned in the device editor header, the switch at the edge so it stays put. */
const NetworkSwitch = ({
  on,
  onChange,
  label = 'Run this network',
  onHint = NETWORK_ON_HINT,
  offHint = NETWORK_OFF_HINT,
}: NetworkSwitchProps) => (
  <div className='flex shrink-0 items-center gap-3'>
    <span className='flex flex-col text-right'>
      <span className={labelClassName}>
        {label} · {on ? 'On' : 'Off'}
      </span>
      <span className={hintClassName}>{on ? onHint : offHint}</span>
    </span>
    <button
      type='button'
      role='switch'
      aria-checked={on}
      aria-label={label}
      onClick={() => onChange(!on)}
      className={cn(
        'canopen-run relative h-5 w-9 shrink-0 rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-50',
        on ? 'bg-brand' : 'bg-neutral-700 dark:bg-neutral-600',
      )}
    >
      <span
        className={cn(
          'absolute left-[2px] top-[2px] h-4 w-4 rounded-full bg-white transition-transform',
          on && 'translate-x-4',
        )}
      />
    </button>
  </div>
)

export { NetworkSwitch }
