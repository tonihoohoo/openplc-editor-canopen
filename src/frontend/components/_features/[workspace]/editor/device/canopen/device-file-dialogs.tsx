import { Modal, ModalContent, ModalTitle } from '@root/frontend/components/_molecules/modal'
import { cn } from '@root/frontend/utils/cn'
import type { CanopenConfig, CanopenEdsInfo, CanopenNode } from '@root/middleware/shared/ports/canopen-types'
import {
  createCanopenNode,
  type DcfImportLine,
  type DeviceFileExport,
  type DeviceFileFinding,
  deviceFindingClause,
  deviceFindingPlace,
  deviceFindingTitle,
  EXPORT_FORMATS,
  type ExportFormat,
  exportStandard,
  importDcfSettings,
  lowestFreeNodeId,
  nodeNameFromEds,
  placeholderAddress,
  type PreparedDeviceFile,
  replaceDeviceFile,
  type ReplaceMapping,
  uniqueNodeName,
} from '@root/middleware/shared/utils/canopen'
import { Fragment, type ReactNode, useMemo, useRef, useState } from 'react'
import { v4 as uuidv4 } from 'uuid'

import {
  cardClassName,
  compactCardClassName,
  compactHeadingClassName,
  headingClassName,
  hintClassName,
  primaryButtonClassName,
  secondaryButtonClassName,
} from './styles'

const ENCODING_NAMES = {
  'utf-8': 'UTF-8',
  'utf-8-bom': 'UTF-8 with a byte order mark',
  'windows-1252': 'Windows-1252',
} as const

type BadgeKind = 'error' | 'warning' | 'fixed' | 'taken' | 'not-taken' | 'ok' | 'dropped' | 'lost'

const BADGE: Record<BadgeKind, { label: string; className: string }> = {
  error: { label: 'Error', className: 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300' },
  warning: { label: 'Warning', className: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300' },
  fixed: { label: 'Fixed', className: 'bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-300' },
  taken: { label: 'Taken', className: 'bg-neutral-100 text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300' },
  'not-taken': {
    label: 'Not taken',
    className: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300',
  },
  dropped: { label: 'Dropped', className: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300' },
  lost: {
    label: 'Not in file',
    className: 'bg-neutral-100 text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300',
  },
  ok: { label: 'OK', className: 'bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300' },
}

const Badge = ({ kind }: { kind: BadgeKind }) => (
  <span className={cn('shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold', BADGE[kind].className)}>
    {BADGE[kind].label}
  </span>
)

const Row = ({ kind, children }: { kind: BadgeKind; children: ReactNode }) => (
  <li className='flex items-start gap-2 border-t border-neutral-100 py-1.5 text-xs text-neutral-800 first:border-t-0 dark:border-neutral-800 dark:text-neutral-200'>
    <Badge kind={kind} />
    <span className='min-w-0 flex-1 break-words'>{children}</span>
  </li>
)

const findingKind = (f: DeviceFileFinding): BadgeKind =>
  f.severity === 'error' ? 'error' : f.rule === 'file-encoding' ? 'fixed' : 'warning'

const FindingText = ({ finding }: { finding: DeviceFileFinding }) => (
  <>
    <code className='font-mono text-[11px]'>{deviceFindingPlace(finding)}</code>: {finding.message}{' '}
    <span className={hintClassName}>({deviceFindingClause(finding)})</span>
  </>
)

/** Findings, errors first; a rule with many findings is folded into one row. */
const FindingList = ({ findings }: { findings: readonly DeviceFileFinding[] }) => {
  const groups = new Map<string, DeviceFileFinding[]>()
  const ordered = [...findings].sort((a, b) => Number(b.severity === 'error') - Number(a.severity === 'error'))
  for (const f of ordered) groups.set(`${f.severity}:${f.rule}`, [...(groups.get(`${f.severity}:${f.rule}`) ?? []), f])
  return (
    <ul data-testid='canopen-file-findings'>
      {[...groups.values()].flatMap((group) => {
        if (group.length <= 3 || group[0].severity === 'error')
          return group.map((f, k) => (
            <Row key={`${f.rule}-${f.line ?? 0}-${k}`} kind={findingKind(f)}>
              <FindingText finding={f} />
            </Row>
          ))
        return [
          <Row key={group[0].rule} kind={findingKind(group[0])}>
            <details>
              <summary className='cursor-pointer'>
                {deviceFindingTitle(group[0])}: {group.length} findings{' '}
                <span className={hintClassName}>({deviceFindingClause(group[0])})</span>
              </summary>
              <ul className='mt-1'>
                {group.map((f, k) => (
                  <li key={k} className='py-0.5'>
                    <FindingText finding={f} />
                  </li>
                ))}
              </ul>
            </details>
          </Row>,
        ]
      })}
    </ul>
  )
}

export const FileCheck = ({ prepared }: { prepared: PreparedDeviceFile }) => {
  const errors = prepared.check.findings.filter((f) => f.severity === 'error').length
  return (
    <div className={cardClassName}>
      <h4 className={headingClassName}>
        File check{' '}
        <span className='normal-case'>
          ({prepared.source.format === 'xdd' || prepared.source.format === 'xdc' ? 'CiA 311' : 'CiA 306'})
        </span>
      </h4>
      {errors === 0 ? (
        <p className='mb-1 text-xs text-green-700 dark:text-green-400'>
          Readable, no errors in the communication objects
          {prepared.check.findings.length > 0
            ? `; ${prepared.check.findings.length} warning${prepared.check.findings.length === 1 ? '' : 's'} that do${prepared.check.findings.length === 1 ? 'es' : ''} not block`
            : ''}
        </p>
      ) : prepared.check.findings.some((f) => f.severity === 'error' && f.index === undefined) ? (
        <p className='mb-1 text-xs text-red-700 dark:text-red-400'>
          The file cannot be read as a CANopen device description.
        </p>
      ) : (
        <p className='mb-1 text-xs text-red-700 dark:text-red-400'>
          {errors} error{errors === 1 ? '' : 's'} in the communication objects (0x1000-0x1FFF). The master cannot
          configure the node from this file; ask the manufacturer for a corrected one.
        </p>
      )}
      <FindingList findings={prepared.check.findings} />
    </div>
  )
}

const DeviceDetails = ({ eds }: { eds: CanopenEdsInfo }) => {
  const count = (pick: (o: CanopenEdsInfo['objects'][number]) => unknown): number =>
    eds.objects.filter((o) => pick(o) !== undefined).length
  const d = eds.details ?? {}
  const rows: Array<[string, string]> = [
    ['Device', [eds.vendorName, eds.productName].filter((s) => s !== '').join(' - ') || 'Unnamed device'],
    ...(d.productText ? [['Product', d.productText] as [string, string]] : []),
    ...(d.orderNumber ? [['Order number', d.orderNumber] as [string, string]] : []),
    ['Identity', `vendor ${hex8(eds.vendorId)}, product ${hex8(eds.productCode)}, revision ${hex8(eds.revision)}`],
    [
      'File',
      [
        eds.source?.fileName ?? eds.fileName,
        d.fileVersion ? `version ${d.fileVersion}` : undefined,
        d.fileModificationDate ?? d.fileCreationDate,
        d.languages?.join(', '),
      ]
        .filter((s) => s !== undefined && s !== '')
        .join(' · '),
    ],
    ...(d.characteristics && d.characteristics.length > 0
      ? [['Characteristics', d.characteristics.map((c) => `${c.value}: ${c.label}`).join(' · ')] as [string, string]]
      : []),
  ]
  const labelled = count((o) => o.info?.label)
  if (labelled > 0) rows.push(['Labels', `${labelled} of ${eds.objects.length} objects`])
  const extra = [
    [count((o) => o.info?.description), 'described'],
    [count((o) => o.info?.unit), 'with a unit'],
    [count((o) => o.info?.values), 'with value meanings'],
    [count((o) => o.info?.bits), 'with bit names'],
  ] as const
  if (extra.some(([n]) => n > 0))
    rows.push([
      'Extra information',
      `${eds.objects.length} objects: ${extra
        .filter(([n]) => n > 0)
        .map(([n, what]) => `${n} ${what}`)
        .join(', ')}`,
    ])
  return (
    <div className={cardClassName} data-testid='canopen-file-details'>
      <h4 className={headingClassName}>Device description</h4>
      <dl className='grid grid-cols-[120px_1fr] gap-x-3 gap-y-0.5 text-xs'>
        {rows.map(([k, v]) => (
          <Fragment key={k}>
            <dt className='text-neutral-800 dark:text-neutral-400'>{k}</dt>
            <dd className='text-neutral-800 [overflow-wrap:anywhere] dark:text-neutral-200'>{v}</dd>
          </Fragment>
        ))}
      </dl>
    </div>
  )
}

const hex8 = (n: number): string => `0x${n.toString(16).toUpperCase().padStart(8, '0')}`

const ImportLines = ({ title, lines }: { title: string; lines: { kind: BadgeKind; line: DcfImportLine }[] }) =>
  lines.length === 0 ? null : (
    <div className={cardClassName}>
      <h4 className={headingClassName}>{title}</h4>
      <ul data-testid='canopen-file-settings'>
        {lines.map(({ kind, line }, k) => (
          <Row key={`${line.what}-${k}`} kind={kind}>
            <span className='font-medium'>{line.what}</span>: {line.detail}
          </Row>
        ))}
      </ul>
    </div>
  )

export type DeviceFileRequest =
  | { kind: 'add'; prepared: PreparedDeviceFile }
  | { kind: 'replace'; prepared: PreparedDeviceFile; node: CanopenNode }

type DeviceFileDialogProps = {
  request: DeviceFileRequest
  config: CanopenConfig
  aliasTaken: (alias: string) => boolean
  onCancel: () => void
  onAdd: (node: CanopenNode, prepared: PreparedDeviceFile) => void
  onReplace: (node: CanopenNode, prepared: PreparedDeviceFile) => void
}

type Choice = 'settings' | 'description'

/** The check result of a chosen EDS or DCF, and for a DCF whether to take its settings. */
export const DeviceFileDialog = ({
  request,
  config,
  aliasTaken,
  onCancel,
  onAdd,
  onReplace,
}: DeviceFileDialogProps) => {
  const { prepared } = request
  const [choice, setChoice] = useState<Choice>('settings')
  const [mapping, setMapping] = useState<ReplaceMapping>('keep')
  const asksChoice =
    request.kind === 'add' &&
    (prepared.source.format === 'dcf' || prepared.source.format === 'xdc') &&
    prepared.hasSettings
  const eds = prepared.eds

  const preview = useMemo(() => {
    if (!eds) return null
    if (request.kind === 'replace') {
      const result = replaceDeviceFile(request.node, eds, uuidv4, placeholderAddress, mapping)
      return {
        node: result.node,
        lines: result.dropped.map((line) => ({ kind: 'dropped' as const, line })),
        warnings: [],
      }
    }
    const nodeId = lowestFreeNodeId(config)
    if (asksChoice && choice === 'settings') {
      try {
        const result = importDcfSettings(eds, prepared.dcf, config, {
          id: uuidv4(),
          newId: uuidv4,
          allocate: placeholderAddress,
          aliasTaken,
        })
        return {
          node: result.node,
          lines: [
            ...result.taken.map((line) => ({ kind: 'taken' as const, line })),
            ...result.notTaken.map((line) => ({ kind: 'not-taken' as const, line })),
          ],
          warnings: result.warnings,
        }
      } catch {
        return null
      }
    }
    if (nodeId === null) return null
    const node = createCanopenNode(eds, {
      id: uuidv4(),
      name: uniqueNodeName(config, nodeNameFromEds(eds)),
      nodeId,
      newId: uuidv4,
      allocate: placeholderAddress,
      defaults: config.network.newNodeDefaults,
    })
    return { node, lines: [], warnings: [] }
  }, [eds, request, config, asksChoice, choice, mapping, prepared.dcf, aliasTaken])

  const refused = !eds
  const title =
    request.kind === 'replace'
      ? `Replace the device file of node ${request.node.nodeId}`
      : refused
        ? `Cannot add a node from ${prepared.fileName}`
        : `Add node from ${prepared.fileName}`
  const confirmLabel = request.kind === 'replace' ? 'Replace' : preview ? `Add node ${preview.node.nodeId}` : 'Add node'
  const confirmRef = useRef<HTMLButtonElement>(null)

  return (
    <Modal open onOpenChange={(open) => (open ? undefined : onCancel())}>
      <ModalContent
        onClose={onCancel}
        className='!inset-x-0 !bottom-auto !top-[7vh] !h-[min(86vh,640px)] max-h-[86vh] w-[640px] p-6 pb-0'
        data-testid='canopen-file-dialog'
        onOpenAutoFocus={(e) => {
          e.preventDefault()
          const confirm = confirmRef.current
          if (confirm && !confirm.disabled) confirm.focus()
          else if (e.currentTarget instanceof HTMLElement) e.currentTarget.focus()
        }}
      >
        <ModalTitle className='text-base font-semibold'>{title}</ModalTitle>
        <p className='text-xs text-neutral-800 dark:text-neutral-400'>
          {request.kind === 'replace'
            ? `${prepared.fileName} takes the place of ${request.node.eds.fileName}. The node keeps its ID, name, settings and startup SDOs wherever the new file allows them.`
            : asksChoice
              ? `${prepared.source.format === 'xdc' ? 'An XDC' : 'A DCF'} of a configured node. Choose whether the node takes the settings saved in it.`
              : `${prepared.source.format.toUpperCase()} file read as ${ENCODING_NAMES[prepared.encoding]}.`}
        </p>
        <FileCheck prepared={prepared} />
        {eds && (prepared.source.format === 'xdd' || prepared.source.format === 'xdc') ? (
          <DeviceDetails eds={eds} />
        ) : null}
        {asksChoice && !refused ? (
          <div className={cardClassName} role='radiogroup' aria-label='DCF settings'>
            <h4 className={headingClassName}>This {prepared.source.format.toUpperCase()} holds a configured node</h4>
            <label className='flex items-center gap-2 py-1 text-xs text-neutral-800 dark:text-neutral-200'>
              <input
                type='radio'
                name='dcf-choice'
                checked={choice === 'settings'}
                onChange={() => setChoice('settings')}
                className='accent-brand'
              />
              <span className='font-medium'>Take its settings</span>
              <span className={hintClassName}>node ID, name, PDOs, supervision and the values listed below</span>
            </label>
            <label className='flex items-center gap-2 py-1 text-xs text-neutral-800 dark:text-neutral-200'>
              <input
                type='radio'
                name='dcf-choice'
                checked={choice === 'description'}
                onChange={() => setChoice('description')}
                className='accent-brand'
              />
              <span className='font-medium'>Use it only as a device description</span>
              <span className={hintClassName}>
                like {prepared.source.format === 'xdc' ? 'an XDD' : 'an EDS'}: lowest free node ID and the device
                defaults
              </span>
            </label>
          </div>
        ) : null}
        {request.kind === 'replace' && !refused ? (
          <div className={cardClassName} role='radiogroup' aria-label='PDO mapping'>
            <h4 className={headingClassName}>PDO mapping</h4>
            <label className='flex items-center gap-2 py-1 text-xs text-neutral-800 dark:text-neutral-200'>
              <input
                type='radio'
                name='replace-mapping'
                checked={mapping === 'keep'}
                onChange={() => setMapping('keep')}
                className='accent-brand'
              />
              <span className='font-medium'>Keep my mapping</span>
              <span className={hintClassName}>PDOs and entries with their IEC addresses and aliases</span>
            </label>
            <label className='flex items-center gap-2 py-1 text-xs text-neutral-800 dark:text-neutral-200'>
              <input
                type='radio'
                name='replace-mapping'
                checked={mapping === 'reset'}
                onChange={() => setMapping('reset')}
                className='accent-brand'
              />
              <span className='font-medium'>Use the new file&apos;s default mapping</span>
              <span className={hintClassName}>the entries get new addresses; their aliases are dropped</span>
            </label>
          </div>
        ) : null}
        {preview && preview.warnings.length > 0 ? (
          <ul className='rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-300'>
            {preview.warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        ) : null}
        {preview && request.kind === 'add' && !refused ? (
          <p className='text-xs text-neutral-700 dark:text-neutral-300'>
            The node is added as node {preview.node.nodeId} named {preview.node.name}. Check that the device uses this
            node ID.
          </p>
        ) : null}
        {preview ? (
          <ImportLines
            title={
              request.kind === 'replace'
                ? 'Not kept with the new file'
                : `Settings from the ${prepared.source.format.toUpperCase()}`
            }
            lines={preview.lines}
          />
        ) : null}
        {request.kind === 'replace' && preview && preview.lines.length === 0 ? (
          <p className='text-xs text-neutral-700 dark:text-neutral-300'>Everything is kept.</p>
        ) : null}
        <div className='sticky bottom-0 -mx-6 mt-auto flex shrink-0 justify-end gap-2 border-t border-neutral-200 bg-white px-6 py-4 dark:border-neutral-800 dark:bg-neutral-950'>
          <button type='button' className={secondaryButtonClassName} onClick={onCancel}>
            {refused ? 'Close' : 'Cancel'}
          </button>
          {refused ? null : (
            <button
              type='button'
              className={primaryButtonClassName}
              ref={confirmRef}
              data-testid='canopen-file-dialog-confirm'
              disabled={!preview}
              onClick={() => {
                if (!preview) return
                if (request.kind === 'replace') onReplace(preview.node, prepared)
                else onAdd(preview.node, prepared)
              }}
            >
              {confirmLabel}
            </button>
          )}
        </div>
      </ModalContent>
    </Modal>
  )
}

type ExportDialogProps = {
  title: string
  format: ExportFormat
  files: readonly DeviceFileExport[]
  missing: readonly CanopenNode[]
  /** What the files do not hold. */
  losses: readonly string[]
  /** A line under the list of what the file leaves out. */
  lossesNote?: string
  saveLabel: string
  /** Options of the picked format, shown below the format row. */
  options?: ReactNode
  /** The formats offered; all of them when absent. */
  formats?: readonly ExportFormat[]
  onFormatChange: (format: ExportFormat) => void
  onCancel: () => void
  onSave: () => void
}

const COLLAPSED_LOSSES = 3

type CheckError = { key: string; file: string; text: ReactNode; plain: string }

const checkErrors = (files: readonly DeviceFileExport[], missing: readonly CanopenNode[]): CheckError[] => [
  ...missing.map((node) => {
    const plain = `node ${node.nodeId} (${node.name}): no device file is stored for it. Use Replace device file... to add it.`
    return { key: node.id, file: '', text: plain, plain }
  }),
  ...files.flatMap((f) => [
    ...f.errors.map((e, k) => ({
      key: `${f.fileName}-e${k}`,
      file: f.fileName,
      text: <FindingText finding={e} />,
      plain: `${deviceFindingPlace(e)}: ${e.message}`,
    })),
    ...f.problems.map((p, k) => ({ key: `${f.fileName}-p${k}`, file: f.fileName, text: p.message, plain: p.message })),
  ]),
]

/** Format choice, its options and the check of the files about to be saved; nothing is saved while one has an error. */
export const ExportDialog = ({
  title,
  format,
  files,
  missing,
  losses,
  lossesNote,
  saveLabel,
  options,
  formats,
  onFormatChange,
  onCancel,
  onSave,
}: ExportDialogProps) => {
  const [showAll, setShowAll] = useState(false)
  const errors = checkErrors(files, missing)
  const ok = errors.length === 0
  const standard = exportStandard(format)
  const picked = EXPORT_FORMATS.find((f) => f.format === format)
  const shown = showAll ? losses : losses.slice(0, COLLAPSED_LOSSES)
  return (
    <Modal open onOpenChange={(open) => (open ? undefined : onCancel())}>
      <ModalContent
        onClose={onCancel}
        className='!inset-x-0 !bottom-auto !top-[7vh] !h-[min(86vh,640px)] max-h-[86vh] w-[640px] gap-3 p-6 pb-0'
        data-testid='canopen-export-dialog'
      >
        <ModalTitle className='text-base font-semibold'>{title}</ModalTitle>
        <fieldset className={compactCardClassName} data-testid='canopen-export-format'>
          <legend className='sr-only'>Format</legend>
          <h4 className={compactHeadingClassName} aria-hidden>
            Format
          </h4>
          <div className='inline-flex overflow-hidden rounded-md border border-neutral-300 dark:border-neutral-700'>
            {EXPORT_FORMATS.filter((f) => !formats || formats.includes(f.format)).map((f) => (
              <label
                key={f.format}
                className={cn(
                  'relative cursor-pointer border-l border-neutral-300 px-3 py-1 text-xs font-medium first:border-l-0 dark:border-neutral-700 [&:has(:focus-visible)]:ring-2 [&:has(:focus-visible)]:ring-inset [&:has(:focus-visible)]:ring-brand',
                  format === f.format
                    ? 'bg-brand text-white'
                    : 'bg-white text-neutral-700 hover:bg-neutral-100 dark:bg-neutral-900 dark:text-neutral-300 dark:hover:bg-neutral-800',
                )}
              >
                <input
                  type='radio'
                  name='canopen-export-format'
                  value={f.format}
                  checked={format === f.format}
                  onChange={() => onFormatChange(f.format)}
                  className='absolute inset-0 m-0 cursor-pointer appearance-none opacity-0'
                />
                {f.label}
              </label>
            ))}
          </div>
          <p className={cn(hintClassName, 'mt-2 text-xs')} data-testid='canopen-export-format-description'>
            {picked?.description}
          </p>
        </fieldset>
        {options}
        {losses.length > 0 ? (
          <div className={compactCardClassName}>
            <h4 className={compactHeadingClassName}>
              Not in the {files.length === 1 ? 'file' : 'files'} ({losses.length})
            </h4>
            <ul data-testid='canopen-export-losses'>
              {shown.map((l) => (
                <Row key={l} kind='lost'>
                  <span className={showAll ? undefined : 'block truncate'} title={showAll ? undefined : l}>
                    {l}
                  </span>
                </Row>
              ))}
            </ul>
            {losses.length > COLLAPSED_LOSSES ? (
              <button
                type='button'
                className='mt-1 text-xs font-medium text-brand hover:underline'
                data-testid='canopen-export-losses-toggle'
                onClick={() => setShowAll(!showAll)}
              >
                {showAll ? 'Show fewer' : `Show all ${losses.length}`}
              </button>
            ) : null}
            {lossesNote ? (
              <p className={cn(hintClassName, 'mt-1 text-xs')} data-testid='canopen-export-losses-note'>
                {lossesNote}
              </p>
            ) : null}
          </div>
        ) : null}
        {ok ? null : (
          <div className={compactCardClassName}>
            <h4 className={compactHeadingClassName}>
              Check of the files{standard ? <span className='normal-case'> ({standard})</span> : null}
            </h4>
            <ul data-testid='canopen-export-results'>
              {errors.map((e) => (
                <Row key={e.key} kind='error'>
                  {e.file ? <code className='font-mono text-[11px]'>{e.file}</code> : null} {e.text}
                </Row>
              ))}
            </ul>
            <p className={cn(hintClassName, 'mt-2')}>Nothing is saved while a file has an error.</p>
          </div>
        )}
        <div className='sticky bottom-0 -mx-6 mt-auto flex shrink-0 items-center gap-2 border-t border-neutral-200 bg-white px-6 py-4 dark:border-neutral-800 dark:bg-neutral-950'>
          <p
            className='line-clamp-2 min-w-0 flex-1 break-words text-xs leading-snug'
            data-testid='canopen-export-check'
            title={
              ok ? files.map((f) => `${f.fileName}: ${f.summary}`).join('\n') : errors.map((e) => e.plain).join('\n')
            }
          >
            {ok ? (
              <>
                <span className='text-green-700 dark:text-green-400'>✓ {exportStandard(format)} OK</span>{' '}
                {files.length === 1 ? (
                  <>
                    <code className='font-mono text-[11px]'>{files[0].fileName}</code>{' '}
                    <span className={cn(hintClassName, 'text-xs')}>{files[0].summary}</span>
                  </>
                ) : (
                  <span className='text-neutral-700 dark:text-neutral-300'>
                    {files.length} files:{' '}
                    <code className='font-mono text-[11px]'>{files.map((f) => f.fileName).join(', ')}</code>
                  </span>
                )}
              </>
            ) : (
              <span className='text-red-700 dark:text-red-400'>
                ✕ {errors.length === 1 ? '1 error' : `${errors.length} errors`}: {errors[0].plain}
              </span>
            )}
          </p>
          <button type='button' className={secondaryButtonClassName} onClick={onCancel}>
            Cancel
          </button>
          <button
            type='button'
            className={primaryButtonClassName}
            disabled={!ok}
            data-testid='canopen-export-save'
            onClick={onSave}
          >
            {saveLabel}
          </button>
        </div>
      </ModalContent>
    </Modal>
  )
}
