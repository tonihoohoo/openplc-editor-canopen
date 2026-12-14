# CANopen — OpenPLC Editor

A CANopen network is a remote device with protocol `canopen`; a CANopen slave is a server (see
[CANopen slave](#canopen-slave)). The editor builds each node from its
device file (EDS, DCF, XDD or XDC), maps its PDOs to IEC locations, and writes everything the runtime's `canopen` plugin
needs into `conf/canopen.json`. The runtime never reads an EDS; its side, and the file format, are
described in the runtime's `docs/CANOPEN.md`.

```
EDS or DCF file → checkEds (CiA 306) → parseEds ┐
XDD or XDC file → checkXdd (CiA 311) → parseXdd ┴→ createCanopenNode → project (remote device JSON)
                                               ↓
               build: validateCanopenProject → generateCanopenConfig → conf/canopen.json
```

CANopen is offered where EtherCAT is: on targets whose capabilities set `ethercat` (Runtime v4).

## Using it

1. Add a remote device and pick **CANopen**. One device is one CAN interface.
2. **Network** tab: the SocketCAN interface on the runtime device (`can0`, spaces around it are
   dropped; 1 - 15 letters, digits, `_`, `.` or `-`), the bit rate (or
   "Leave as configured" for a link set up outside the runtime), the master node ID, the master's
   heartbeat (100 ms for a new network), the real-time priority of the bus work on the runtime
   (1 to 97, default 90, above the PLC tasks), SYNC (none, once per PLC cycle, or a fixed period
   of 1000 to 10000000 µs) and the NMT state the nodes get when the PLC stops (the master stays on the
   bus while the PLC is stopped, with its heartbeat, supervision and the online tools, and the next
   PLC start starts the nodes again without a reset when the network's bus settings did not change). Further groups set the startup and error
   behaviour, TIME and the defaults for new nodes (see "Startup and supervision options").
3. **Nodes** tab: **Add node from device file...** reads an EDS, DCF, XDD or XDC file, picks the
   lowest free node ID and maps the PDOs the file defines by default. Set the node ID to the one set
   on the device. The file is checked first (see "Device files"), and a dialog shows the result
   before the node is added.
4. For each node:
   - **General**: name, node ID, **Optional node**, **On at PLC start**, **Started by** (the master
     or the PLC program), which identity values the master checks at boot
     (vendor ID and product code by default; the revision is off so newer firmware still boots),
     supervision (heartbeat with the node's producer time and the master's timeout, or node guarding
     with guard time and life time factor, taken from the file for a node that is not initialized,
     where a value of 0 or none is an error; when the file makes the producer time 0x1017 read-only,
     the field shows the file's time, disabled, and the timeout is checked against it, and a time
     of 0 there means the node sends no heartbeat), what the node's inputs do
     when it is lost, and the `%IB` that reads its NMT state. **Watch the master** is on for a node
     whose EDS has a writable 0x1016: the node then reacts when the master's heartbeat stops, for
     example when the runtime dies, by going pre-operational (or stopped, or nothing, through
     0x1029:1 when the EDS has it). The master writes these after the startup SDOs. It needs a
     master heartbeat shorter than the node's timeout.
   - **Inputs** / **Outputs**: the transmit PDOs (PLC inputs, `%I`) and receive PDOs (PLC outputs,
     `%Q`) the node uses. A new node uses the PDOs its file makes valid and maps by default.
     **Add TPDO** / **Add RPDO** adds the lowest PDO number the file defines and the node does not
     use, with the file's defaults; past PDO 4, where the file gives no COB-ID, it gets the lowest
     free COB-ID of the network (0x181-0x57F, then 0x681-0x6DF). The bin removes a PDO; a PDO the
     file defines and the node does not use is switched off on the node at boot (COB-ID bit 31). A
     PDO the node keeps sending because the file makes its COB-ID read-only is named under the list.
     A PDO's COB-ID, transmission type, event timer and inhibit time can be changed, and its entries
     added, removed and reordered (drag handle or the up and down buttons; the order is the layout
     of the frame). The arrow of an entry moves it to the end of another PDO of the node, with its
     address and alias; a PDO it does not fit in is listed disabled with the reason. **Add object**
     opens a list of the objects the EDS marks as mappable, searchable by index (`6401`,
     `0x6401:01`) or name; an entry that would take the PDO over 64 bits is listed but disabled. A
     mapping the EDS marks read-only is fixed.
   - **Follow the node ID**: the COB-ID is shown as the node ID plus a base (`node ID + 0x180 =
     0x182`) and moves when the node ID changes. PDO 1 to 4 of a new node follow it; turn it off for
     a fixed COB-ID.
   - **Exchanged by the master** (on by default): off, the master still writes the PDO's settings
     and mapping to the node at boot, but the PDO has no addresses and is not exchanged with the
     PLC: its entries show "Not exchanged: no PLC value" in the Address and Alias columns, and the
     line under the PDO's title says which way it is set. Use it for a PDO between two nodes: one
     node's TPDO and another node's RPDO on the same COB-ID. Both PDOs name the other end, the network checks accept the shared COB-ID, and they
     warn about an RPDO whose COB-ID no node sends.
   - The transmission type is one of synchronous acyclic (0), synchronous every N SYNC (1-240),
     event-driven manufacturer specific (254) or event-driven device profile (255); choices outside
     the EDS's `LowLimit`/`HighLimit` are disabled and the EDS default is marked. Remote request
     (RTR) types 252 and 253 are not supported: an EDS default of 252 or 253 becomes 255, and the
     build refuses them. A synchronous type on a network without SYNC shows a warning.
   - A TPDO the master exchanges has a **Receive timeout** (off at 0; shown disabled, with its value
     kept, while the master does not exchange the PDO): the master's RPDO event timer (`0x14xx:05`). When the PDO does not arrive in that time the master reports it late, logs it and
     treats the inputs as it does for a lost node. A timeout shorter than the event timer, or shorter
     than two SYNC intervals of a synchronous PDO on a fixed SYNC period, shows a warning. So does a
     timeout on a PDO the node sends only after a change (type 0, or 254 and 255 without an event
     timer): while the inputs are steady it would be reported late, and with "Inputs when the node
     is lost" at "Set to 0" its inputs would read 0. The event timer checked is the EDS default when
     the master does not write it. The network checks offer to set the event timer to half the
     timeout, rounded down to the PLC cycle, or to clear the timeout when no event timer helps. It
     is written as `receive_timeout_ms` in `canopen.json` format version 2.
   - Under each PDO setting and the node heartbeat, the hint names the object it writes (for
     example `0x1800:05`). A setting the EDS leaves out or marks read-only is shown read-only, as the
     master does not write it.
   - **Startup SDOs**: values written after the PDO and heartbeat settings, in order, each time the
     node boots; rows can be reordered. Each row shows the object's name (with its array or record
     name), takes the data type from the EDS, offers TRUE/FALSE for a BOOLEAN, and shows the EDS
     default and range. **Add object** lists the useful objects only: it leaves out the PDO
     parameters and heartbeat the editor writes itself, entry counters (sub-index 0), objects mapped
     in an enabled RPDO and objects already in the list; **Show all objects** lists them too, with
     the reason. **Add by index** adds an object the EDS does not define. The master never stores
     values in the node (0x1010); startup SDOs to 0x1010 and 0x1011 are refused, and restoring
     defaults is the node's own option.
   - **Written at boot**, above the startup SDOs, lists every write the master makes to the node at
     boot, in the real order: restore defaults, supervision, emergency, SYNC window, TIME, PDO
     parameters and mapping (and the switch-off of PDOs the node does not use), the startup SDOs,
     then the heartbeats the node watches. Each row names the setting that makes it (a link to its
     tab) and what happens when the node refuses it: generated writes always stop the boot.
   - **If refused** on each startup SDO: **Stop the boot** (default; the master boots the node again
     later), **Continue** with the next write, or **Jump to line** N, a startup SDO at least two lines
     below; the lines in between are skipped. In a wide editor the choice has its own "If refused"
     column; in a narrow one it opens from the gear button of the row, and a row that does not stop
     the boot shows a chip such as "If refused: jump to line 5" under its value. A jump to a line that
     is gone, not later, the next line (use Continue), or not written because its object refuses
     writes is an error. A write refused
     with Continue or Jump is logged, and the node's Status tab lists it under "Refused writes at
     boot". Written as `on_abort` and `jump_to` in `canopen.json` format version 4.
   - Startup SDOs on VISIBLE_STRING objects take text; OCTET_STRING and DOMAIN objects (also DOMAIN
     objects of an EDS, ObjectType 0x2) take hexadecimal bytes, such as `01 A2 FF`; 1 to 1024
     bytes. A REAL value given as `0x...` is its IEEE 754 bit pattern, as in a device file.
   - **Add gap** on a PDO adds a dummy entry of 1, 8, 16 or 32 bits (0x0001, 0x0005, 0x0006,
     0x0007), for a device whose PDO layout has a reserved part; the sizes come from the file's
     `[DummyUsage]` (XDD `dummyUsage`), and the button is off without it. A gap has no address or
     alias. A default mapping keeps its dummy entries as gaps, and an entry for an object the file
     does not describe becomes a gap of its size with a warning, so the later entries keep their
     offsets. In a read-only default mapping, an object the master cannot read (a 24-bit value, for
     example) becomes gaps of its length with a warning; in a writable one it is left out of the
     mapping the master writes, also with a warning.
   - An RPDO whose event timer (`0x14xx:05`) the node has writable has a **Deadline (ms)**, 0 for
     none: the node reacts (CiA 301) when the PDO stops arriving. The master then sends that RPDO at
     least every half of the deadline, rounded down to the PLC cycle, also when no output changed;
     the field shows that period. A deadline shorter than two PLC cycles stops the build.
   - On the **Network** tab, a bit rate a node's EDS marks unsupported (`BaudRate_x=0`) is disabled
     and names the node.
5. Give entries aliases and bind variables to them, as with other remote I/O. An entry keeps its
   address when other entries, PDOs, nodes or devices are added, removed or moved: a new entry takes
   the lowest free address, and a removed one leaves a hole. Only an entry whose address a hardware
   pin takes moves. An address must lie inside the runtime's I/O image (index 65535 at most); a slave object's address is checked the same way.
6. Split an entry into bits with its **Bits** button: see [Bits of a PDO entry](#bits-of-a-pdo-entry).

Problems that would stop the build are listed at the top of the editor as they appear.

**Run this network**, the switch in the editor's header, turns the whole network off and on. New
networks are on. A network that is off is left out of `conf/canopen.json` (when no network is on, the
bundle has no `conf/canopen.json` and the upload needs no runtime with CANopen), and the build log
names it. It keeps its nodes, mappings, addresses and aliases, so variables stay bound; its inputs
read 0 and its outputs go nowhere. Its problems are still listed, under "Fix these before turning the
network on", but do not stop the build, and checks between networks leave it out. The project tree
shows it dimmed with an **Off** tag.

**During a debug session** the network, node and slave pages are read-only, like the editor's other
pages: a note at the top says so, and every setting, **Add node**, **Remove node**, **Replace device
file**, **Import...**, the **Fix all** buttons and the switch in the header are disabled until the
session closes. What changes nothing in the project stays usable: the tabs, **Expert view**,
**Export...**, the Status and Online tabs, the boot write list of the SDOs tab and the device tools
of [device commissioning](#device-commissioning). Its **Add to project...** and the export options
the project remembers are locked too.

### Editing and saving

A field commits its value when it loses focus or on Enter. The first keystroke marks the page
unsaved, so closing, opening and quitting ask to save the changes as for any other page. **Save
File**, **Save Project** and **Save As** also commit the field that has focus; a value the field
refuses keeps the field open with the reason, and nothing is saved until it is corrected. A page
closed while a field has focus keeps the field's value, like a blur. Decimal fields read decimal only, so node ID `010` is 10; hexadecimal fields (object
numbers, COB-IDs) still take the device-file syntax. Changes on the network, node and slave pages are
in the undo history (Undo first puts back text typed in the focused field), and **Don't Save** on closing the tab restores the last saved settings. Saving
the project never writes anything to a device. On the Nodes tab, the breadcrumb shows the selected
node's ID and name, and the network and slave switches say **On** or **Off** next to their label.

### Bits of a PDO entry

An UNSIGNED8, UNSIGNED16 or UNSIGNED32 entry of an exchanged PDO has a **Bits** button on the Inputs
and Outputs tabs. Switched on, the entry gets one row per bit (bit 0 is the lowest), each a BOOL with
its own `%IX` (input) or `%QX` (output) address and alias; the entry itself then has no address and
no alias, so it is used either as one value or as bits, never both. The bits take whole free bytes
of `%IX` or `%QX` (one, two or four; bits 0-7 in the first byte, 8-15 in the next), and keep their
addresses as other entries change. Bit names come from the device file: an XDD or XDC that names the
bits of the object (a struct) gives those names, a field wider than one bit naming each of its bits
"Name 0", "Name 1", ...; otherwise they are "Bit 0" to "Bit n". The names are read-only; the alias is
the name the program uses. Switching off frees the bits' addresses and gives the entry one address
again. When the switch would drop an alias that a PLC variable is located at, the editor asks first;
those variables then show the missing alias warning.

The node maps, sends and receives the entry as one value, as before. The runtime splits an input
into its bits and packs the output bits into the value at each scan; when inputs are zeroed or held
on node loss, the bits follow. The entry is written to `conf/canopen.json` with a `"bits"` list of
locations instead of a `"location"` (format 14). A PDO that is no longer exchanged drops the bits
with the entry's address. The DBC export gives each bit a 1-bit signal named by its alias, and the
HTML I/O list has one BOOL row per bit address.

## Device files

**Limits.** A device file larger than 8 MiB is refused with its size. A count read from a file (the
sub-objects of `CompactSubObj`, the entries of a PDO mapping) is cut to 255, and the check warns when
a file asks for more. Exported EDS and DCF files hold every value on one line. A node name may not be
a word of Structured Text (`INT`, `IF`, `END_VAR` and so on), as it becomes a program constant.

**Check.** Every EDS or DCF file is checked against CiA 306 (`checkEds`) before a node is made from
it. The dialog lists the findings by rule, each with its clause, section, key and line; rules with
many findings are folded. Most findings are warnings and the node is added. Errors in the
communication area (0x1000-0x1FFF) that are not about limits only, and a file without
`[DeviceInfo]`, refuse the file: the dialog then has only **Close**. The file is read as UTF-8 (with
or without a byte order mark) or, failing that, as Windows-1252, with a warning, since CiA 306 asks
for ASCII. Objects whose `DataType` or `AccessType` cannot be read are left out of the node, with a
warning. Objects with `ObjFlags` bit 0 (refuse write on download) are never written by the master.
A `CompactPDO` file gets the PDOs it leaves implicit, numbered from the lowest free ones. PDO mapping
entries that name an object the file does not describe, or with a length other than the object's
type, are warned about. `[DeviceCommissioning]`, a common misspelling, is read as
`[DeviceComissioning]` with a warning. A modular device (`[SupportedModules]`) gets a warning: only
the base device's objects are used.

**Adding a node from a DCF.** A DCF with settings (`ParameterValue`, `[DeviceComissioning]`,
`Denotation`) offers **Take its settings** (the default) or **Use it only as a device description**.
Taking them sets the node ID (when it is free, else the lowest free one, with a warning), the name,
the PDOs, supervision, emergency, TIME, watching the master, heartbeat consumers and the reaction to
errors, turns other changed writable values into startup SDOs, and turns denotations of mapped
entries into aliases. The dialog lists what is taken and what is not (for example 0x1010 and 0x1011,
which are never written, or a heartbeat consumer for a node the network does not have), and warns
when the file's bit rate differs from the network's.

**XDD and XDC files (CiA 311).** An XDD is the XML counterpart of an EDS and an XDC that of a DCF.
The editor reads CiA 311 version 1.1 and 1.0 files (`parseXdd`): the identity, the object list of the
communication network profile and, from the device profile, each object's label and description (in
English when the file has it, else its first language), unit and multiplier, range (an empty
`lowLimit` or `highLimit` is no limit), value meanings,
bit fields (`struct` data types) and parameter group, and for the device the order number, product
text, file version and dates, languages and characteristics. An object's type, access and default
come from its parameter when the object list leaves them out. A DOMAIN is read like a VAR, and a VAR
that has sub-objects like a RECORD. The CiA 311 check (`checkXdd`) looks at the XML, the profile
container and bodies, every `uniqueIDRef`, data type codes against the parameters' types, access,
PDO mapping, object types, values and limits, `subNumber` and sub-index 0, PDO mapping entries,
`deviceCommissioning` and the CiA 301 types of the communication objects. As for an EDS, only errors
in the communication area that are not about limits refuse the file; the version 1.0 namespace, a
missing namespace and unknown attributes are warnings. The import dialog shows a device card with
what the file holds, and leaves out rows the file has nothing for. An XDC with actual values,
denotations or `deviceCommissioning` offers its settings like a DCF; a `nodeID` outside 1 to 127
counts as not set and a bit rate without a unit is read as kbit/s.

**Object information.** Wherever the editor names an object, it shows what the file says about it:
the object pickers show group, unit and description, find objects by them, and show the highlighted
object's details in a pane beside the list; a startup SDO shows the file default with its meaning and
offers the file's value list; the Online tab shows a read value's meaning, scaled value and unit, or
its set bits and fields, below the value. Clicking the name of a startup SDO or an Online row opens
all of it. An XDD object is named by its label; an Online row (also in device commissioning) shows
the file's own name first with the label below it when the two differ. Where the file says nothing, the editor shows the meanings of the CiA 301 communication
objects and the CiA 401 generic I/O objects (`standard-meanings.ts`, in our own words), marked with
the standard's name.

**Export.** **Export...** on a node page and **Export network...** at the top of the Network tab open
a dialog that asks for the format (`EXPORT_FORMATS` in `device-export.ts`). Any node can be exported
in any format, whatever file it was added from; the dialog lists what the picked format does not hold
(`exportLosses`).

- **DCF** writes `node_<id>.dcf`: the node's EDS with a `ParameterValue` for every value the master
  writes at boot, `Denotation` for aliases, `[DeviceComissioning]` (node ID, name, bit rate, network
  name) and an updated `[FileInfo]`. Leading comments say that the master writes these values at each
  boot and that a node is reset to its defaults with 0x1011 sub 1 before taking them over. A mapping
  the device fixes is written too, so the DCF read back gives the same entries.
- **EDS** writes the stored file as it was added, unchanged, under its own name. A node added from a
  DCF gets that DCF without its values, names, commissioning and export comments, named after its
  `LastEDS`.
- **XDC** writes `node_<id>.xdc`: the node's XDD with `actualValue` on every object the master writes
  at boot (the same values a DCF gets), `denotation` for aliases and a `deviceCommissioning` (node
  ID, name, bit rate, network name).
- **XDD** writes a stored XDD unchanged, a stored XDC without its actual values, denotations and
  commissioning, or, for a node from an EDS or DCF, a CiA 311 v1.1 XDD written from the description
  (`writeXdd` in `device-writer.ts`). A node from an XDD or XDC exported as EDS or DCF gets an EDS
  written from its description (`writeEds`), so the descriptions, units, value meanings and bit names
  of the XDD are lost, as the dialog says.
- **DBC** writes the frames on the bus and how to decode them, for CAN analysers (`buildDbc` in
  `dbc-export.ts`): `node_<id>.dbc` for a node (its frames plus NMT, SYNC, TIME and the master's
  heartbeat), or `<network>.dbc` for the network, a single file and no zip. It needs no stored device
  file and cannot be read back. PDOs become messages with little-endian signals named by alias or
  object, REAL32 as float, XDD units, multipliers and value meanings as unit, factor and value tables,
  and named bits as 1-bit signals (an entry split into bits gets one 1-bit signal per bit, named by
  its alias); the IEC address is a comment and an `IecLocation` attribute, the
  event timer or SYNC period gives `GenMsgCycleTime`, the inhibit time `GenMsgDelayTime`. Heartbeat
  frames decode the NMT state and toggle bit, EMCY frames the error code with the CiA 301 texts and
  each error register bit. SDO frames (0x600 and 0x580 plus the node ID) decode through extended
  multiplexing: command byte, index high byte, index low byte, sub-index, then the typed value, with
  raw data on every level the device file does not describe. Requests, confirmations, segmented
  initiates and aborts name the object; aborts give the CiA 301 abort text. Segment data over 4 bytes
  and block transfers show only raw bytes. Names longer than 32 characters are cut with a hash and
  keep their full name in the long-name attributes; multiplexer signals always get names of 32 characters
  or less (by node ID when the node name is long), since some readers resolve `SG_MUL_VAL_` by long name. No device identity is written. The DBC options
  (`CanopenConfig.export.dbc`, `dbcExportOptions`) leave out PDOs, NMT, SYNC, TIME, heartbeat and node
  guarding, EMCY or SDO, and choose SDO values for every object in the device files (the default) or
  only the startup SDO and mapped objects, which also makes the file smaller and faster to load. A
  frame type the network does not use is disabled with the reason. The options are kept in the
  project and do not change `conf/canopen.json`. Before saving, the file is checked for duplicate or
  out-of-range IDs, DLCs over 8, signals outside their message and overlapping signals.

A network export writes one zip: a DCF or XDC per node, or an EDS or XDD per stored file (DBC and HTML write one
file). Each exported file is checked again and **Save** is disabled when one has an error.

The dialog has a fixed size. The formats are one row of buttons with the picked format's description
below; the options of the format (DBC: frame chips and the SDO values select; HTML: section chips; `export-options.tsx`)
follow. What the files do not hold shows three lines, its count and **Show all**; the content scrolls
as one area. The bottom bar shows the check result beside **Cancel** and **Save**: the file name and a
summary, or the first error and the number of errors, which are then listed in full above. An option
change only changes texts and counts; a disabled control stays in its place. **Save** opens the system save dialog attached to the editor window (`ProjectPort.exportFile`); a platform without it downloads the file.

**HTML documentation.** The HTML format writes a document for people, not a device file: one
`<network>.html` for a network or `node_<id>.html` for a node, built from the configuration alone
(`html-export.ts`), so no stored device file is needed. It has the network settings, a table of the
nodes, every CAN identifier the configuration puts on the bus (a COB-ID with two senders is marked),
an I/O list by address with aliases, units, value meanings, bit names and the PLC variables that use
each address, and per node its identity and device file, how the master handles it, each PDO as a
picture of its bits and a table, the startup SDOs and the writes the master makes at boot with their
values decoded. The object dictionaries are left out unless chosen. The sections are picked in the
dialog and kept in the project (`canopenConfig.export.html`), never in `conf/canopen.json`. The file
has no scripts and loads nothing from elsewhere, so it opens offline in any browser; printed, it uses
A4 landscape pages and starts each node on a new page. The editor does not read it back.

**Replace device file...** on a node page swaps the node's file for a newer one, in any of the four
formats. The node keeps its ID, name, startup SDOs and options where the new file still allows them.
The dialog asks whether to keep the node's PDO mapping (entries with their addresses and aliases,
the default) or to use the new file's default mapping, and lists what is not kept before anything
changes.

**Remove node** on a node page asks "Are you sure?" first, with one line naming what goes with the
node: its PDO mapping, its startup SDOs and the number of PLC variables located at its aliases or
addresses, which become unlocated. Only **Remove** removes the node; Cancel or Escape keeps it.

**Storage.** The text of each file is kept in the network's device file
(`devices/remote/<name>.json`, `files`, by SHA-256), and each node names its file in `eds.source`
(format, file name, SHA-256), so a project exports DCFs without the original files. Files no node uses
are removed.

**Cross-check.** `.github/workflows/canopen-dcf-crosscheck.yml` compares the check, and the DCFs the
editor exports, with two independent checkers pinned to a commit: Lely's dcf-tools lint and the
EdsDcfNet checker, and reads the exported DCFs back with EdsDcfNet
(`.github/scripts/canopen-dcf-roundtrip/`) to compare their values and `[DeviceComissioning]` with the
editor's. EdsDcfNet follows CiA 306-1 v1.4.0; its warnings without an editor finding are listed as
notes in the job summary and do not fail it. It runs on pull requests to `canopen` that change the checks, the parsers, the
import or export code, their fixtures or the cross-check files; otherwise the job is skipped. The
corpus and the editor's verdicts come from `__tests__/dcf-crosscheck-writer.test.ts`; the comparison
rules are in `.github/scripts/canopen_dcf_crosscheck.py`, and accepted differences, each with its
CiA 306 clause, in `.github/scripts/canopen-dcf-crosscheck-exceptions.json`. The same job validates
the CiA 311 fixtures (`__tests__/fixtures/cia311/`, each with its expected schema verdict in
`expected.json`) and every XDD and XDC the export writes against the CiA 311 v1.1 schema, taken at run
time from the pinned EdsDcfNet commit and never added to this repository, and reads the exports back
with EdsDcfNet (`.github/scripts/canopen_xdd_crosscheck.py`).

**DBC cross-check.** `.github/workflows/canopen-dbc-crosscheck.yml` loads the DBC files the export
writes (`__tests__/dbc-crosscheck-writer.test.ts`) with cantools in strict mode and with canmatrix,
fails a load over 60 seconds, and decodes with cantools the PDO, NMT, heartbeat and EMCY frames
listed in the corpus's `expected.json`, every SDO command byte in both directions, and the SDO
transfers (expedited, segmented, aborts) python-canopen makes between a client and a server on a
virtual bus, comparing every expedited value with the typed signal
(`.github/scripts/canopen_dbc_crosscheck.py`). It runs on pull requests to `canopen` that change the
DBC writer, the export code, their tests or its own files (`.github/scripts/canopen-dbc-changed.sh`),
and when started by hand; otherwise the job is skipped.

## Startup and supervision options

The node page has a basic and an expert view; the **Expert view** switch is an editor preference,
kept across sessions and not in the project. The basic view shows the name, node ID, optional,
on at PLC start, started by, supervision, inputs on loss, watch the master with its timeout, and the state channel. The expert
view adds the settings below. An expert setting that is not at its default stays visible in the
basic view, marked "expert".

| Node setting                          | Effect                                                                                                                                                                                                          |
| ------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Identity check (expert)               | Vendor ID, product code and revision checked at boot                                                                                                                                                            |
| Optional node                         | The network runs without it; the master keeps looking for it and starts it when it appears                                                                                                                      |
| On at PLC start                       | On by default. When off, the master does not look for, boot, supervise or warn about the node and sends it no PDOs, until the program turns it on with `CANOPEN_NODE_ENABLE`                                     |
| Started by                            | Master (default): the master starts the node once it is configured. PLC program: after every boot the node waits pre-operational ("Waiting for program start") until the program sends it `NMT` start            |
| No initialization (expert)            | No identity check, restore or configuration SDOs; the master only starts the node, which keeps its settings                                                                                                     |
| Restore defaults (expert)             | Restores defaults through a writable 0x1011 sub (1 all, 2 comm, 3 app, 4+ manufacturer), resets, then configures the node                                                                                       |
| Node guarding                         | Writes 0x100C and 0x100D (and 0x1017 = 0); the master guards the node and loses it when it stops answering                                                                                                      |
| Heartbeats this node watches (expert) | Extra 0x1016 entries after the master's, for heartbeats of other nodes                                                                                                                                          |
| When the master is gone (expert)      | 0x1029:1 for a node that watches the master                                                                                                                                                                     |
| Emergency messages (expert)           | On by default; the COB-ID the master listens on, written to 0x1014 when it differs from the EDS. Off and greyed out when the EDS has no 0x1014, or a read-only one with bit 31 set or a COB-ID of 0 (check and fix warns that its emergencies are not watched); with a read-only 0x1014 the COB-ID is the EDS value, greyed out |
| Receive TIME (expert)                 | Writes 0x1012 so the node takes the network's TIME                                                                                                                                                              |

**On at PLC start** and **Started by** are written as `enabled` and `start` in `canopen.json` format
version 5. A node that is not initialized can also be started by the program: it gets no SDOs and
waits once it is found.

With **No initialization** the heartbeat or guarding values shown are the EDS defaults, read-only.
A setting the node cannot take is greyed out, and hovering it says why (the missing object, or No
initialization).

Network settings: **Boot-up timeout** (2000 ms) after which a mandatory node that is not up is
reported; **On node error** restarts the node and keeps trying, or stops it until the PLC restarts;
**SYNC window** is written to the 0x1007 of the nodes that have one; **Send TIME** makes the master
send the runtime's time of day on a COB-ID (0x100) and period; **Defaults for new nodes** pick the
supervision (automatic: heartbeat when the device has a writable 0x1017, else node guarding), the
heartbeat timeout as a percentage of the producer time (150 %) and whether emergencies are on
(nodes whose EDS has no 0x1014 get them off).

The editor checks the network as it is edited and lists the results at the top, errors (which
stop the build) and warnings (which do not), each with **Show** and, where there is one, a fix:
heartbeat timeouts not longer than the heartbeat (set to the default percentage), COB-ID clashes
(move to a free COB-ID), a startup SDO that makes a node a second SYNC producer (remove it), a SYNC
window not shorter than the SYNC period, restore on a node that is not initialized or has no such
sub-index (turn it off), heartbeats watched that no node sends, receive timeouts on TPDOs sent only
after a change (set an event timer or clear the timeout), and times that are not multiples of the
PLC cycle (round up), a SYNC period outside 1000 - 10000000 µs (set to the nearest valid multiple of
the PLC cycle), and node guarding on a node that is not initialized whose file gives a guard time
or life time factor of 0 (use heartbeat when the node sends one, else none). Every value written
to `canopen.json` lies in the range the runtime takes; `__tests__/runtime-ranges.test.ts` holds a
copy of those ranges, taken from the runtime's parser, and must change with it. **Fix all** applies every fix as one change. These options need
`canopen.json` format version 3 or later.

## Node ID of a node

The node ID on a node's **General** tab must match the node ID set on the device: DIP switches, the
device's own tool, or stored over LSS in [device commissioning](#device-commissioning). The master
does not give node IDs at start. A project from an older editor whose nodes got their ID from the
master over LSS opens with that setting dropped; give those devices their node ID once in device
commissioning, with Store. `canopen.json` (format version 15) has no `lss` object on a node.

## Device commissioning

**File > CANopen device commissioning...** (with a project open) opens a window for one device at a
time on the CAN bus of the runtime the editor is connected to, apart from the project's networks. It
needs a runtime that lists `"commission"` in `canopen.features` and a stopped PLC; otherwise it says
why it offers nothing. Without a connection it offers **Open Device → Configuration**, where you
connect before opening it again. While a network is in a debug session, everything but **Add to project...**
works.

- **The bus.** Pick the **CAN interface** and the **Bit rate** (the rate of the project's network on
  that interface, else the interface's own rate, else 125 kbit/s; there is no automatic detection),
  then **Open the bus**. A runtime that lists `"interfaces"` in `canopen.features` gives the list its
  computer's CAN links, with their state and bit rate, followed by project interfaces it does not have;
  an older runtime gets the project's interfaces (can0 when there is none). **Type a name...** takes any
  other name. The runtime opens service mode for
  commissioning: the master sends nothing of its own and reaches any node ID 1 to 127. When a network the
  runtime keeps on the bus at PLC stop runs on the interface, the window asks first: **Leave the bus
  and open** takes the interface over until the next PLC start, which boots all the network's nodes
  again. The bus closes when the window closes, when the PLC starts, and after 5 minutes without a
  request. When the runtime closes it by itself, for example after a link reset or bus-off, the window
  says so and offers **Open the bus** again. A click outside the window does not close it; its close
  button and Escape close it at once while the bus is closed, and ask first while it is open (Escape
  then keeps it open). A request to open or close the bus is finished before the next one starts; when
  its outcome is not known, the window says so and offers **Refresh status**.
- **Find devices** reads 0x1000 and 0x1018 of node IDs 1 to 127 (a few seconds), listening for
  heartbeats, boot-ups and emergencies meanwhile, and then searches for devices without a node ID by
  LSS fastscan (about 7 s per device). The list shows the devices with a node ID in order, then the
  IDs that were only heard (they sent but did not answer SDO reads: a wrong bit rate or no SDO server),
  then the devices without a node ID by their LSS address. Each row names the device by the device file
  it matches; a device with a node ID and no matching file is then read for its 0x1008 (manufacturer
  device name) and named by it. A vendor is named in plain text, next to its hex ID, when any device
  file of the project or one picked in the window has that vendor ID.
- **Device file.** A device gets the project's device file (any CANopen network) with its vendor ID
  and product code, the same revision first, else the newest. **Choose file...** takes another EDS,
  DCF, XDD or XDC for this window session, with a warning when it is for another device; **None**
  works without one, reading and writing objects by index, sub-index and data type. A device file
  is never required.
- **Node ID and memory.** **Set node ID** gives the device a new node ID over LSS (CiA 305) and
  always stores it; an ID another found device uses is refused. A device that had an ID keeps it until
  it is reset: the card offers **Reset device**. **Find devices** keeps the selected device selected by
  its LSS address, so after the reset it picks the device at its new ID. **Set bit rate** stores a new bit rate after a confirmation that this
  device is the only one on the link, and is blocked while more than one device answered; the device
  takes it at its next power-on, and the card offers to open the bus at the new rate. With a device file
  that says no LSS, these are greyed with the reason. **Device memory** has **Save to device** (0x1010)
  and **Restore defaults** (0x1011), each with a scope list from the device file, or without one from
  the sub-indexes the device reports (when those reads fail, it says so with the reason). Both ask
  first and show the request as in progress until the device answers; when the device refuses with 0x08000022, the
  card offers **Enter pre-operational and retry** (NMT Enter pre-operational, then the same write
  once more), and after a save it offers **Start remote node** to set it back to operational. A save
  the device took in the state it was in offers nothing. After a restore it offers the reset that makes
  it take effect.
- **Objects** is the node's Online tab for this device, from its device file: Read all, filters,
  **Any object...**, and in the expert view writes and the NMT buttons. Without a device file the list
  is empty and **Read all** is greyed: use **Any object...**. Its "Default" column is the
  device file's default, and the filter "Differs from default" shows the objects that differ.
- **Add to project...** adds the device as a node of a CANopen network of the project with the node
  ID it has now, its device file (a picked file is imported with the node) and the file's default
  PDOs. With no CANopen network in the project it makes a new one on the window's interface and bit
  rate. It refuses a node ID the network uses, and warns when the network runs at another bit rate
  than the device was found at. The device panel then names the network and node it was added as.

## Live status

While the editor is connected to a runtime whose `/api/capabilities` lists `"status"` in
`canopen.features`, the CANopen device editor reads `GET /api/canopen/status` once a second and shows:

- a dot before each node: green operational, amber booting, waiting for the program's start, or
  operational with an active emergency or a late PDO, red not answering, boot failed or lost, grey
  waiting, stopped, off ("Off at PLC start" or "Off by the program"), an optional node that is
  absent, or not in the running program; its tooltip gives the state and the reason;
- the bus status under the network header: the controller state, error counters, bus load and
  dropped frames, how often the runtime reset the link (after a bus-off, at a wrong bit rate or when
  it stopped sending), and, while the link is faulty, when the runtime is not permitted to reset it
  (reset it by hand then);
- a **Status** tab on each node: the state and since when, the reason of the last failure in words
  (for example "The product code is 0x43 where 0x42 was expected"), the NMT state, boot attempts and
  losses, the last emergencies with their code, error register bits and data, late PDOs, and the
  node's events with local times, together with the network's own events (bus state, link resets,
  service mode, PLC start and stop), and whether the node is optional or stopped after an error until
  the PLC restarts. A node held by a command from the online tools is "Held by you"; in service
  mode the nodes are "Service mode", and the network's events include "PLC stopped" and "PLC started" when the runtime keeps it on the bus.

SDO abort codes, emergency codes (CiA 301 communication and protocol codes, else the class) and
error register bits are shown in words next to their values. When a read fails the last status stays,
greyed, with "Status unavailable". Nothing is shown when the editor is not connected or the runtime
does not list the feature. The polling stops when the device editor closes or the connection ends.
The network is matched by the device's name. A network that is off is not read: its header says
"Off in the project", with no dots and no Status tab.

## Online tools

While the editor is connected to a runtime that lists `"sdo"` in `canopen.features`, each node has an
**Online** tab. It sends its requests to `POST /api/canopen/request`;
SDO requests are jobs the editor polls after 10, 20 and 50 ms and then every 100 ms. The network is
the device's network in the runtime's status. A network that is off in the project has no Online tab,
and turning it off closes the service mode the editor opened.

- **Basic view (read only).** Every object of the node's EDS with index, name, type, access, the value
  in the project (the value the master writes at boot, marked with `*`, else the EDS default) and the
  value read from the node, in fixed columns that do not move while values load; long values wrap.
  When the tab is too narrow for a readable name, type and access move under the name and, in the
  expert view, the Write field under the node's value; narrower still, the project value moves under
  the node's value too. Search over index
  and name; filters for all objects, "Differs from project" (highlighted), writable objects and
  objects mapped in a PDO; Read per object and Read all with progress and Stop; decimal or hex;
  strings decoded. Read all goes on while another tab or node is shown and ends when done or stopped.
  A refused read shows a short text in the row and the abort code in words on hover.
  **Any object…** opens a reader for any index and sub-index, by data type or as raw hex bytes; an
  object the EDS lists starts with its EDS data type.
  The tools stay usable through two failed status reads in a row and grey out from the third.
  Refusals and failures show in red, a value that differs from the project on a light blue ground,
  and questions in an amber box.
- **Expert view.** A Write field on each writable object, with the same typed parsing and EDS limits
  as startup SDOs; the object is read back after the write, and the project is not changed. A write
  to an object the master writes at boot says that the value lasts until the node boots again.
  Problems and refusals show on a line under the row; when the node refuses a write with 0x08000022
  (not in its present state), that line offers **Enter pre-operational and retry**: NMT Enter
  pre-operational, then the write again.
  **Node state** shows the node's state and NMT state with the NMT buttons, named as in CiA 301
  (Start remote node, Enter pre-operational, Stop remote node, Reset node, Reset communication); all
  but Start remote node ask first. With **Send to all nodes of the
  network** ticked, the buttons send to every node and the question says so. Questions and results
  show to the right of the buttons, so the card keeps its size.
  Any object also writes; it never writes 0x1010 or 0x1011: saving and restoring is done in
  [device commissioning](#device-commissioning), one device at a time.
- **PLC stopped.** While the PLC is stopped, the network header says what the tools reach. When
  the runtime keeps the network on the bus ("PLC stopped, outputs zero"), the tools work on it as
  while the PLC runs. When no network by this name runs and the runtime lists the `"service"`
  feature, the first request opens service mode with the network's settings and nodes by itself
  (there is no button for it); the master then sends nothing of its own, the NMT state follows the
  commands sent and the nodes' heartbeats and boot-ups, and the header says that no network runs and
  the bus is open with the project's settings. Closing the device editor closes it; the runtime
  closes it before the PLC starts and after 5 minutes without a request.

## PLC function blocks

The editor ships the **canopen** library ("CANopen" in the library tree) with CiA 405 function blocks for the
project's CANopen networks and the runtime's own CANopen slaves. The project's first CANopen network or
slave turns it on; it can be turned off and
on in the project's libraries like any other. The blocks are C++ blocks that run inside the program and
hand each request to the runtime's canopen plugin, so a call never waits for the bus. They find the plugin
once and keep its function table when the plugin says the table stays valid across PLC stops and
starts (plugins of this release onwards); with an older plugin they look it up on each call. While no
plugin is found, only one call in 1024 looks for it again, so no scan waits for the system's library
loader.

A build includes only the blocks the project uses: a block whose name appears nowhere in the project's
POUs, global variables or data types is left out, so an enabled library adds no build time until a
block is used.

| Block                                 | What it does                                                       |
| ------------------------------------- | ------------------------------------------------------------------ |
| `SDO_READ4`, `SDO_WRITE4`             | Read or write an object of 1 to 4 bytes (`DATA : DWORD`)           |
| `SDO_READ_DATA`, `SDO_WRITE_DATA`     | Read or write up to 256 bytes (`DATA : ARRAY[0..255] OF BYTE`)     |
| `SDO_READ_STRING`, `SDO_WRITE_STRING` | Read or write a text object of up to 254 characters                |
| `NMT`                                 | Send an NMT command to a node, or with `DEVICE := 0` to every node |
| `GET_STATE`                           | A node's NMT state as the master sees it                           |
| `GET_LOCAL_NODE_ID`                   | The master's node ID                                               |
| `GET_CANOPEN_KERNEL_STATE`            | The bus state (no error, error passive, bus off, no driver)        |
| `RECV_EMCY`, `RECV_EMCY_DEV`          | Emergency messages of the network, or of one node, oldest first    |
| `CANOPEN_NODE_ENABLE`                 | Turn a node on or off while the PLC runs (`ACTIVE`, a level)       |
| `CANOPEN_NODE_STATUS`                 | How the master runs a node (`RUNSTATE`) and its settings           |
| `CANOPEN_NETWORK_STATE`               | `MANDATORY_UP`, `OPTIONAL_UP` and node counts of a network         |
| `CANOPEN_SLAVE_STATUS`                | This runtime's slave: NMT state, master heartbeat, bus, errors     |
| `CANOPEN_SLAVE_NMT`                   | Put the slave into operational, stopped or pre-operational itself  |
| `CANOPEN_SLAVE_EMCY`                  | One emergency of the program on the slave, active while `ENABLE`   |
| `CANOPEN_SLAVE_WRITTEN`               | How often the master wrote an object of the slave (`COUNT`, `NEW`) |

- **Addressing.** `NETWORK` counts the networks that are on from 1 (default 1) and `DEVICE` is the node
  ID. Each network and node name is also a constant of the program, so `DEVICE := io2` and
  `NETWORK := line_1` work. A name must be an identifier, unique across the networks (case does not
  matter) and must not be a name of the project or of the library; the node page lists a clash and
  the build refuses it.
- **Handshake.** A rising edge of `ENABLE` starts a request. `BUSY` is TRUE until it ends, then
  `CONFIRM` or `ERROR` stays until `ENABLE` goes FALSE. `TIMEOUT := T#0s` uses the network's SDO
  timeout. The state blocks answer in the same call while `ENABLE` is TRUE. Instances are independent,
  so one block type can be used many times with different names.
- **Errors.** `ERROR` is a `CANOPEN_KERNEL_*` constant; `ERRORINFO` holds the SDO abort code when the
  node refused (`CANOPEN_KERNEL_OTHER_ERROR`) and `ERRORTEXT` says the same in words with the network,
  node and object. A runtime without the canopen plugin, or one too old, gives
  `CANOPEN_KERNEL_NO_DRIVER`.
- **Types.** STruC++ does not export a library's enumerations, so the CiA 405 enumerations are `USINT`
  types (`CANOPEN_KERNEL_ERROR`, `DEVICE_STATE`, `TRANSITION_STATE`, `CANOPEN_RUN_STATE`) with their values as constants
  (`STOPPED`, `START_REMOTE_NODE`, ...). `CANOPEN_DWORD_TO_REAL` and `CANOPEN_REAL_TO_DWORD` keep every
  bit for REAL32 objects.
- **Node control.** The three `CANOPEN_` blocks have no CiA 405 counterpart. `CANOPEN_NODE_ENABLE`
  sends one request per change of `ACTIVE` while `ENABLE` is TRUE; `BUSY` until the master has
  applied it, then `CONFIRM`. The choice lasts until the PLC stops. `CANOPEN_NODE_STATUS.RUNSTATE` is a
  `RUN_*` constant (`RUN_WAITING_START`, `RUN_OPERATIONAL`, `RUN_DISABLED`, ...), and its `ERRORTEXT`
  gives the reason while the node is failed, lost or held. `CANOPEN_NETWORK_STATE.MANDATORY_UP` is TRUE
  when every mandatory node that is on is operational or waits for the program's start, so a program
  can wait for it and then start the waiting nodes with `NMT`. `NMT` with `DEVICE := 0` skips nodes
  that are off. These blocks need the runtime's block interface version 2; an older runtime gives
  `CANOPEN_KERNEL_NO_DRIVER` with a text asking for an update.

  A program for a machine whose gripper (node `Gripper`) is optional per machine and whose I/O
  module (node `IO_Module`, started by the PLC program) must start only once every mandatory node
  is up:

  ```
  gripper(ENABLE := TRUE, DEVICE := Gripper, ACTIVE := has_gripper);
  net(ENABLE := TRUE);
  io(ENABLE := TRUE, DEVICE := IO_Module);
  start_io(ENABLE := net.MANDATORY_UP AND io.RUNSTATE = RUN_WAITING_START,
           DEVICE := IO_Module, STATE := START_REMOTE_NODE);
  ```

  with `gripper : CANOPEN_NODE_ENABLE`, `net : CANOPEN_NETWORK_STATE`, `io : CANOPEN_NODE_STATUS` and
  `start_io : NMT`. After every new boot of `IO_Module` the start is sent again.
- **PLC stop and start.** A request in progress when the PLC stops is cancelled; after a start the
  blocks begin again from idle. `SDO_WRITE4` with `DATALENGTH := 0` takes the object's size from the
  node's EDS.
- **Slave blocks.** The four `CANOPEN_SLAVE_` blocks work on a [CANopen slave](#canopen-slave) of the
  project, not on a network. `SLAVE` counts the slaves that are on from 1 (default 1), and each slave's
  name is a constant too (`SLAVE := Line_IO`); the slave page's **In the PLC program** panel shows both.
  None of them waits for the bus, and an unknown slave gives `CANOPEN_KERNEL_NET_ID_UNKNOWN`.
  - `CANOPEN_SLAVE_STATUS` answers in the same call while `ENABLE` is TRUE: `STATE` (a `DEVICE_STATE`
    constant, `NOT_AVAIL` while the interface is not open), `OPERATIONAL`, `NODEID`, `MASTERWATCHED`,
    `MASTERSEEN`, `BUSSTATE` (`BUS_ERROR_ACTIVE`, `BUS_ERROR_PASSIVE`, `BUS_OFF`, `BUS_UNKNOWN`),
    `ERRORREGISTER` (0x1001) and `EMCYACTIVE`. The values are at most 100 ms old.
  - `CANOPEN_SLAVE_NMT` changes the slave's own NMT state (CiA 301 local control) on a rising edge of
    `ENABLE`: `STATE` is `START_REMOTE_NODE`, `STOP_REMOTE_NODE` or `ENTER_PRE_OPERATIONAL`; a reset is
    refused with `CANOPEN_KERNEL_WRONG_PARAMETER`. `BUSY` until the slave is in that state, then
    `CONFIRM`. A master, ours included, sees a slave that leaves operational this way as having left
    by itself and acts on its own node error setting; raise an emergency first so it knows why.
  - `CANOPEN_SLAVE_EMCY` holds one emergency per instance, up to 31 per slave: while `ENABLE` is TRUE
    it is active with `ERRORCODE` and `INFO` (bytes 4 to 7 of the EMCY), and the slave sends EMCY
    0000h once the last one clears. A change of `ERRORCODE` or `INFO` while active sends one more
    EMCY. The error register gets the generic bit and the bit of the code's class (2xxx current, 3xxx
    voltage, 4xxx temperature, 8xxx communication, FFxx manufacturer). 0000h, 6200h (PLC stop) and
    8130h (master lost) are the slave's own and refused. A PLC stop clears every program emergency;
    after the start the instances raise theirs again.
  - `CANOPEN_SLAVE_WRITTEN` counts the master's writes of one object from the master (`INDEX`,
    `SUBINDEX`), by SDO or RPDO and also with the same value: `COUNT` since the slave started and
    `NEW` TRUE in the call after it changed. An object in an RPDO counts every frame.

  These blocks need the runtime's block interface version 3; an older runtime gives
  `CANOPEN_KERNEL_NO_DRIVER` with a text asking for an update. A slave that raises an alarm and leaves
  operational while it lasts:

  ```
  overheat(SLAVE := Line_IO, ENABLE := temp > 80.0, ERRORCODE := 16#4210, INFO := REAL_TO_UDINT(temp * 10.0));
  leave(SLAVE := Line_IO, ENABLE := overheat.ACTIVE, STATE := ENTER_PRE_OPERATIONAL);
  ```

  with `overheat : CANOPEN_SLAVE_EMCY` and `leave : CANOPEN_SLAVE_NMT`.

The library's sources are in `resources/libraries/canopen/` (`library.json`, `src/types.st`,
`src/shared.inc`) and the block templates in `src/backend/shared/canopen/library-blocks.ts`;
`npm run build:canopen-lib` writes `resources/libraries/canopen/blocks/` and
`resources/libraries/canopen.stlib`, and a unit test fails while they are stale. The names, the
constants and the EDS size table come from `src/middleware/shared/utils/canopen/plc-names.ts` and are
appended to the program at build time.

## CANopen slave

A server with protocol `canopen-slave` makes the runtime a CANopen device (a slave) on a CAN
interface, so another CANopen master can read and write PLC data. It is offered where the CANopen
master is, and a project may have several, one per interface; an interface cannot carry a CANopen
network and a slave at the same time. The page follows the layout of a master node page: the
header has **Expert view**, **Import...** (see [Importing a device file](#importing-a-device-file-into-the-slave)), **Export...** and **Run this slave**, a problem list counts what stops the
build with a **Show** link that opens the field or row, and the tabs are General, Data (number of
objects), PDOs (number of PDOs in use) and Status:

- **General**: the same cards and two-column fields as a node page. **CAN interface**: interface and bit
  rate (or "Leave as configured"). **Node**: node ID and **Started by** (the master's NMT start, or
  the slave itself after its boot-up). **How this slave gets node ID N**: fixed in the project, or set
  by an LSS master (see [LSS](#lss)). **Supervision**: heartbeat producer time 0x1017 (always sent) and
  **Watch the master**, which shows the master's node ID, the master timeout (0x1016:01; off is 0)
  and what happens when the master is gone (0x1029:01, with EMCY 8130h). **When the PLC stops**: the
  values to the master (hold or zero, with EMCY 6200h) and the slave's NMT state (0x1029:02: no change,
  pre-operational from operational, or stopped; the master can change it and its NMT start brings the
  slave back). **Identity**: device name 0x1008, vendor name for the device file, vendor ID, product
  code and revision in 0x1018, software version 0x100A. Then the
  [device file details](#xdd-details-of-the-slave) and the **In the PLC program** card, which names
  the slave for the [slave blocks](#plc-function-blocks).
- **Data**: the application objects, one table **From the master** (`%I`, index 0x2000 and up) and one
  **To the master** (`%Q`, 0x2100 and up). Each object has a place, name, type (the numeric types and
  STRING), an exchange (**PDO**, **By master** (a PDO object in no default PDO), **SDO only** or **Constant**), its address from the registry, an
  alias, a default and, from the master, an optional range; the slave refuses SDO writes outside it
  (abort 0609 0031h / 0032h). A constant has no address, and a STRING is always a constant. See
  [Objects packed as 8 bits](#objects-packed-as-8-bits) for the **UNSIGNED8 (8 × BOOL)** type.
  Object numbers come by themselves: a new object takes the first free sub-index of its direction's
  groups (0x2000 from the master, 0x2100 to the master, then the other groups of that direction) and,
  when they are full, a new empty group from 0x2200 up; it never goes into a group of the other
  direction. Change a number only when the master or a spec needs a fixed one: type it, or pick a
  group in the field's menu (its own groups with the number the object would get, a **New group**, and
  the other direction's groups shown but not selectable). A number outside 0x2000:01 - 0x5FFF:FE is
  refused with the reason for its area (data types, communication objects, device profiles,
  standardized variables). An object in a group of the other direction gets a warning that does not
  stop the build, with a link that moves it back. An empty minimum and maximum show the limits of the
  type. In the Expert view a row above each index gives its direction, object count, highest
  sub-index and free sub-indexes.
- **PDOs**: the default layout of up to 16 RPDOs and 16 TPDOs of 8 bytes each, one card per PDO with
  the same fields as a master node's PDO. A new object marked PDO goes to the first PDO of its
  direction with room, or to a new one; the layout is kept, so an object stays where it is when
  others change. **Add RPDO** and **Add TPDO** add an empty PDO of the lowest free number, and the
  bin removes a PDO (its objects stay mappable, in no default PDO). Each object row can be dragged or
  moved up and down within its PDO; its arrow menu moves it to another PDO of its direction (a full
  one shows why not), to a new PDO, out of the default PDOs, or makes it SDO only, and its bin takes
  it out of the PDO. An object in no default PDO (exchange **By master** on the Data tab) is
  listed under **Not in a default RPDO/TPDO**: it is mappable in the device file and the slave, and
  the master maps it into a PDO of its choosing; until then it is read and written by SDO. Each used
  TPDO has a **Transmission type** (sync acyclic 0, every N SYNC, or event 254/255, with inhibit time
  and event timer for the event types); each RPDO has a **Receive timeout** (0x140n:05, 0 for off): when no
  frame comes in time the slave sends EMCY 8250h, keeps the last values and its NMT state, and clears
  the error with the next frame. PDOs 1-4 use the pre-defined COB-IDs from the node ID. PDOs 5-16 have
  none in CiA 301: their **COB-ID** is **Given by the master** (checked; the slave starts them off, 0x80000000,
  until a master writes a COB-ID, and a master project that adds the slave's device file gives them
  the lowest free COB-ID) or, unchecked, fixed (a value that does not follow an LSS node ID, for a master that
  does not set it or with **Started by** the slave itself, which warns about a PDO given by the master). A
  fixed COB-ID that is reserved or used by another PDO of the slave stops the build. The master may
  remap all PDOs in pre-operational; values are not stored over a restart. The **In** column of the
  Data tab names each object's PDO and opens this tab at it ("master" for an object in no default PDO).
- **Status**: the running slave as the runtime reports it, read once a second while the editor is
  connected, also while the PLC is stopped. It sends nothing to the slave. From the top: one notice
  when needed, a state strip (NMT state and who set it, the master's heartbeat with its age and
  allowed time, PLC running or stopped with the heartbeat time in use, active emergencies with the
  error register and the 0x1003 history count), the PDOs in use (COB-ID, how they are sent, the
  mapped objects, frame count and age of the last frame), the values of every Data row (Decimal or
  Hex, with the project default) and the slave's last 50 events (the master's NMT commands, SDO
  writes and refusals, heartbeat, emergencies, PLC, bus). NMT changes and emergencies of the PLC
  program, and the NMT state taken at a PLC stop, are named as such.

The Status tab marks every setting where the running slave differs from what the project's slave has
after a PLC start: the heartbeat time, the master watch time, the behaviour on master loss and on a
PLC stop, each
PDO's use, COB-ID, transmission type, timers and mapping, and the values of SDO-only parameters from
the master (objects in a PDO change with every frame and are not compared). The notice counts them;
they hold until the slave restarts. The notice shows one of, by priority: not connected; the slave
off in the project; the runtime does not run the slave (it joins the bus at the first PLC start after
an upload); the runtime too old to report slaves in detail; the slave not on the bus with the
runtime's reason; the master lost; the PLC stopped; the runtime running another version (node ID,
interface or objects differ; values it does not report show "-"); settings changed by the master.
While the runtime reports the slave's link, the header shows its bus line (state, error counters,
load, link resets) like a network's.

### Objects packed as 8 bits

The type **UNSIGNED8 (8 × BOOL)** is an UNSIGNED8 on the bus (one byte in a PDO, works with any
master) whose eight bits are separate BOOL addresses in the program, as CiA 401 packs digital I/O:

- The row opens into eight bit rows, bit 0 to 7, each with a name, its own `%IX` (from the master) or
  `%QX` (to the master) address, an alias and a default checkbox. The eight addresses are bit 0 to 7
  of one image byte, so the row shows them as `%IX0.0-0.7`; the row itself has no address and no
  range, and it is exchanged by PDO or SDO only.
- Changing a row to this type keeps its object, name and default, frees its `%IB` or `%QB` address
  and takes the first image byte whose eight bits are all free; the bits are named Bit 0 to Bit 7.
  Changing it back frees the eight addresses and their aliases.
- The PDOs tab shows the object as one byte ("8 bits"); the Status tab shows its value with one dot
  per bit and the names of the bits that are on.
- The EDS describes it as UNSIGNED8. The XDD names the bits through a struct data type, so a master
  network that adds the XDD shows the bit names in its DBC and HTML exports.
- `conf/canopen.json` (version 13 and later) lists the eight locations in the object's `bits` in place of
  `location`.

### XDD details of the slave

The slave page has the same **Expert view** switch as a master's node page, with the same remembered
setting, so turning it on or off in one place does so on every CANopen page. It adds what only an XDD
(CiA 311) holds; none of it reaches the runtime except the hardware version, and none of it raises the
suggested revision.

- **Data**: each row has a ▸ that opens its details: a **Description** (up to 1000 characters), for a
  whole-number object **Value meanings** (raw value and text, up to 64, inside the type and the row's
  range), for a numeric object a **Unit** (up to 32 characters) and a **Scale** (multiplier, not 0,
  and offset; the engineering value is (raw + offset) × multiplier), and a **Group** picked from the
  slave's groups or typed new. A packed object keeps its bit names and takes a description and group.
  With a unit, scale or meanings, the Default column shows the engineering value or the meaning
  ("0 · Off", "215 · 21.5 °C") and the Status tab's values do the same, in decimal also in Hex mode
  ("7 · no meaning" when no meaning fits).
- **General**: a **Device file details** panel below Identity with the **Product text** (up to 1000
  characters), **Order number** (up to 245, the device name when empty), **Hardware version** (up to
  255 printable ASCII characters; it sets 0x1009, a read-only object a master can read by SDO, absent
  when empty) and **Characteristics** (up to 16 name and value pairs).
- In the basic view the details are hidden: a row with details shows an "i" mark whose tooltip lists
  them, and the Device file details panel shows only when something is filled in, marked "expert". A
  problem in a hidden detail offers to turn the expert view on.
- The XDD writes each object's details as a parameter of the device profile (label, description,
  allowed values with their texts, unit and multiplier, offset) and the groups as parameter groups;
  with value meanings it also writes the allowed range (the row's own, else the type's), so the
  meanings do not narrow what a master may write. The product text, order number and characteristics
  go in the device identity and capabilities. A master network that adds the XDD shows the units,
  scaled values, value names and groups. The EDS keeps only the order number (`OrderCode`) and 0x1009;
  with EDS picked, the export dialog lists what the file leaves out, by kind and count.

### Importing a device file into the slave

**Import...** in the slave header reads an EDS, DCF, XDD or XDC and runs the same device file check
as adding a master node; an error stops the import with the findings. The dialog then offers:

- **Replace the slave** (default): the identity (0x1018 sub 1-3, 0x1008, 0x1009, 0x100A, vendor
  name), heartbeat 0x1017, master watch 0x1016:01, error behaviour 0x1029:01-02, LSS support, the XDD
  device details and, from a DCF or XDC, the node ID and bit rate come from the file, and so do the
  application objects and the default PDO layout. The direction follows the access type (rw, wo,
  rww from the master; ro, rwr to the master; const a constant), the exchange the PDO mapping flag,
  and the defaults are the DCF or XDC values where it has them. PDO 5-16 take the file's COB-ID when
  it is enabled, otherwise the master gives it; a mappable object in no default PDO is left "By
  master". The CAN interface, priority, on PLC stop and start alone stay as they were. The dialog
  says how many objects (and their aliases) it replaces.
- **Add objects**: a list of the file's objects, all ticked; an object whose number the slave already
  uses cannot be ticked. The ticked objects join the slave, PDO objects in the first PDO of their
  direction with room (else "By master"); nothing else changes.

A **Not imported** list names, by group, what the slave cannot take: objects outside
0x2000:01 - 0x5FFF:FE (device profile objects 0x6000 - 0x9FFF among them), types the slave does not
hold (BOOLEAN, OCTET_STRING, DOMAIN, UNICODE_STRING, 24/40/48/56-bit types, a text the master
writes), PDOs over 16, PDO entries over 8 bytes or of objects not imported, COB-IDs of PDO 1-4 other
than the pre-defined ones, and values outside the slave's range. Imported objects get free IEC
addresses. After an import the page shows **Undo import**, which brings the slave back as it was
until the next edit. The file itself is never changed or kept; a slave exported as XDD and imported
again comes back with the same objects, details and layout.

### LSS

The General tab's **How this slave gets node ID N** card (layer setting services, CiA 305) lets an LSS
tool find the slave and change its node ID and bit rate. **Fixed in the project** is the default;
the settings below show only with LSS on, and are kept while it is off:

- **Fixed in the project, changeable over LSS (CiA 305)** turns LSS on. The slave starts with the
  node ID above unless an LSS tool stored another one. The exported EDS then has `LSS_Supported=1`
  and the XDD `layerSettingServiceSlave="true"`. A project from an older editor whose slave waited
  for a master's node ID opens with the node ID above.

In the expert view (a setting off its default stays visible in the basic view, marked as expert):

- **Serial number** (0x1018:04, the last part of the LSS address after the vendor ID, product code and
  revision): **Automatic (per device)**, the default, is made once on the runtime device and kept, so
  copies of the project on other devices differ; **Fixed** takes a number from 0x00000001, which must
  differ between slaves with the same identity on one bus.
- **The master may change the bit rate** (on by default): a bit rate the master configures and
  stores is used from the slave's next start. Off, the slave answers "not supported".

When the master sends Store, the node ID and bit rate it set are kept on the runtime device and win
over the project's values, also after a restart, a new upload or a runtime update, until they are
forgotten. Default COB-IDs (EMCY, SDO, PDOs 1-4) follow the node ID in use.

On the Status tab, the **LSS** card of a running LSS slave shows the node ID in use and where it
comes from (the project, stored by a master, or given and not stored), the bit rate in use, the serial
number (in hexadecimal) and what is stored on the runtime; the expert view adds the LSS state
(*Normal*, or *Selected by a master* while a master configures it). **Forget stored LSS values...** asks first
and then removes the stored values (request `slave_lss_forget`, runtimes that list the `slave_lss`
feature); the slave restarts with the project's node ID and bit rate. The tab compares the PDO COB-IDs
at the node ID in use, so a node ID from the master is not shown as a change.

### Settings a master saves

In the expert view the General tab's **Saved settings** card has **Keep settings a master saves**
(off by default; on, it stays visible in the basic view, marked as expert). On, the slave has the
objects 0x1010 (store parameters) and 0x1011 (restore default parameters), which the exported EDS
or XDD lists, and a master can save the slave's PDO, heartbeat and error behaviour settings
(communication) and the parameters it wrote (application) on the runtime device. Saved values win
over the project's at every start, reset node and upload, until a master removes them with
0x1011 (the project's values return at the next reset node) or they are forgotten. A change to the
slave in the project makes the runtime ignore values saved for the old version. Off, the objects do
not exist and a master writes its settings again at every boot.

On the Status tab the **Saved settings** card of a running slave shows which areas are saved, the
number of values and when. **Forget stored settings...** asks first and then removes them (request
`slave_settings_forget`); the slave restarts with the project's values.

**Run this slave** turns it off without losing its objects and addresses. **Export...** (EDS or XDD)
writes the slave's device file from the same description the runtime builds its object dictionary
from, checks it (CiA 306 or CiA 311) and suggests the next revision when the objects or PDOs changed
since the last export, so a master that imported the old file is not fed the wrong layout. A master
project imports the file like any other node's.

At build time each slave that is on becomes an item of `devices` in `conf/canopen.json` (format 13 and later);
the file is written when only a slave is on. The checks that stop the build name the slave and the
field or object.

## Installing a release and the runtime check

This fork's releases are on its GitHub Releases page (`v<upstream version>-canopen.<N>`); it installs as
OpenPLC Editor (CANopen), beside an installed upstream OpenPLC Editor and with its own settings
([canopen-releases.md](canopen-releases.md#installing-beside-the-upstream-editor)), and the update notice then offers newer releases of the fork. The
runtime's **Change version** dialog lists the runtime fork's releases. How releases are made is in
[canopen-releases.md](canopen-releases.md).

Before uploading a project with a CANopen device, the editor reads `canopen.configVersions` from the
runtime's `/api/capabilities`. A runtime without the CANopen plugin, or one that does not read the
project's `canopen.json` version, is refused with a message naming both versions, because it would
accept the upload and ignore the CANopen configuration. The check uses the runtime version the build
reads for its other runtime checks and runs with them, just before the upload. Projects without an enabled CANopen network or slave are not checked, and builds without an
upload never are. A target offers CANopen when its capabilities say `canopen` (the simulator and
Runtime v4 do), independently of EtherCAT.

## Addresses

Entries and the CANopen slaves' objects take addresses from the central registry (`docs/iec-address-registry.md`): the consumer
kind is `canopen`, one consumer per node, and each entry's channel id is stable across edits. New
entries are written with a placeholder of the right class (`%IB0`, `%QX0.0`, ...) and
`projectActions.updateCanopenConfig` reallocates, so the placeholders land on free addresses. An
entry of a PDO the master does not exchange has no address and no alias. An entry split into bits
claims one channel per bit (`<entry channel>.<bit>`) and none for itself. A slave's objects claim
as consumer `CANopen slave <name>`, node `objects`, with the object's id as the channel id; a new
object gets the lowest free address of its class in `projectActions.updateCanopenSlaveConfig`.

## Data model and code

| Piece                                                     | Where                                                                  |
| --------------------------------------------------------- | ---------------------------------------------------------------------- |
| Types (`CanopenConfig`, `CanopenNode`, `CanopenPdo`, ...) | `src/middleware/shared/ports/canopen-types.ts`                         |
| Project schema                                            | `CanopenConfigSchema` in `src/backend/shared/types/PLC/open-plc.ts`    |
| EDS parser                                                | `src/middleware/shared/utils/canopen/eds-parser.ts`                    |
| CiA 306 check (rules, file reader, values)                | `src/middleware/shared/utils/canopen/eds-check.ts`, `eds-document.ts`, `eds-values.ts` |
| DCF import, export and Replace device file                | `src/middleware/shared/utils/canopen/dcf-import.ts`, `dcf-export.ts`, `device-import.ts` |
| XDD and XDC reader, CiA 311 check, export                 | `src/middleware/shared/utils/canopen/xdd-parser.ts`, `xdd-check.ts`, `xdd-export.ts` |
| Export formats and losses, files written from a description | `src/middleware/shared/utils/canopen/device-export.ts`, `device-writer.ts` |
| DBC export and its options                                 | `src/middleware/shared/utils/canopen/dbc-export.ts`, `.../device/canopen/export-options.tsx` |
| HTML documentation export                                 | `src/middleware/shared/utils/canopen/html-export.ts` |
| Object information (meanings, units, bits) and standard meanings | `src/middleware/shared/utils/canopen/object-info.ts`, `standard-meanings.ts` |
| Node construction and edits                               | `src/middleware/shared/utils/canopen/model.ts`                         |
| Editing rules (transmission types, SDO objects, search)   | `src/middleware/shared/utils/canopen/editing.ts`                       |
| Build checks and editor warnings                          | `src/middleware/shared/utils/canopen/validate-canopen-config.ts`       |
| Checks with fixes                                         | `src/middleware/shared/utils/canopen/check-fix.ts`                     |
| `conf/canopen.json`                                       | `src/middleware/shared/utils/canopen/generate-canopen-config.ts`       |
| Store action                                              | `projectActions.updateCanopenConfig`                                   |
| Status answer schema                                      | `src/middleware/shared/ports/canopen-status.ts`                        |
| Status texts and code decoders                            | `src/middleware/shared/utils/canopen/diagnostics/`                     |
| Status polling                                            | `src/frontend/hooks/use-canopen-status.ts`                             |
| Online requests and answers                               | `src/middleware/shared/ports/canopen-online.ts`                        |
| Online tools (jobs, values, scopes)                       | `src/middleware/shared/utils/canopen/online.ts`                        |
| Online tools and service mode in the editor               | `src/frontend/hooks/use-canopen-online.ts`                             |
| Values read online and Read all, kept across tabs         | `src/frontend/hooks/use-canopen-online-reads.ts`                       |
| Device editor                                             | `src/frontend/components/_features/[workspace]/editor/device/canopen/` |
| Slave model, checks, `devices` output and device file     | `src/middleware/shared/utils/canopen/slave.ts`                         |
| Slave page and store action                               | `.../editor/server/canopen-slave/`, `projectActions.updateCanopenSlaveConfig` |
| Slave Status tab: values, changed settings, notice, events | `src/middleware/shared/utils/canopen/slave-online.ts`, `useCanopenSlaveStatus` |

The parsed EDS (identity, PDO counts, object dictionary) is stored on the node, so a project opens
and builds without the original file. For each PDO the generator writes the configuration SDOs in
the CiA 301 order: disable the PDO (COB-ID bit 31), clear the mapping, write the entries, set the
count, write the transmission type, inhibit time and event timer, and enable it. TPDO COB-IDs are
written with bit 30 set (no RTR). A PDO the file defines and the node does not use, or one with no
entries, is only disabled. A PDO the master does not exchange is written the same way but left out of
the node's `tpdos` and `rpdos`. Objects the EDS marks read-only are not written.

## Tests

- Slave: `src/middleware/shared/utils/canopen/__tests__/slave.test.ts` (layout, values, checks,
  output, EDS and XDD export read back), `slave-e2e-fixture.test.ts` and the page in
  `.../editor/server/__tests__/canopen-slave-editor.test.tsx`; the Status tab in `slave-online.test.ts`
  (decoding, changed settings, notices, event texts) and `canopen-slave-online.test.tsx`, and its key
  views (running, changed by the master, PLC stopped, master lost, LSS and Forget, saved settings and Forget, not running) in
  `e2e/canopen-slave-online.spec.ts`.
- Unit: `src/middleware/shared/utils/canopen/__tests__/` (parser, CiA 306 check with the fixtures in
  `fixtures/cia306/`, DCF import and export, XDD and XDC reading, the CiA 311 check with the fixtures
  in `fixtures/cia311/`, XDD and XDC export, DBC export, HTML export, object information, model, editing rules, generator, validator,
  receive timeout, node options and checks, the runtime's `canopen.json` ranges, status schema and texts, online tools), the status polling in
  `src/frontend/hooks/__tests__/use-canopen-status.test.ts`
  with the generic I/O module EDS in `__tests__/fixtures/`, the store action in
  `src/frontend/store/__tests__/canopen-config.test.ts`, and the device editor in
  `.../device/canopen/__tests__/`.
- End-to-end: `e2e/canopen-*.spec.ts` drive the built app (Playwright, Electron). They cover adding a
  node from an EDS and building it, removing a node, PDO and startup SDO editing, adding and removing PDOs, moving entries, PDOs between two nodes, aliases, entries split into bits, the Network tab settings and
  the bit rates the nodes support, the defaults for new nodes, the checks that stop a build and their
  fixes, receive timeouts, node options, EDS and DCF import and export, the basic and expert view, heartbeat consuming, emergency and
  TIME settings, turning a network off, the PLC block library and node names in a program, the upload check against a runtime without CANopen, and,
  against a fake runtime on port 8443 (`e2e/helpers/canopen-runtime.ts`), the live status, the Online
  tab, service mode and device commissioning. Run them locally with
  `npx playwright test e2e/canopen-` after the build steps in CLAUDE.md ("Electron e2e").
- CI: `.github/workflows/canopen-ui.yml` runs on every pull request to `canopen`, on pushes to
  `canopen` and when started by hand. A pull request runs only the specs its changed files need
  (`.github/scripts/canopen-ui-select.mjs`): each `e2e/canopen-*.spec.ts` starts with a
  `// ci-covers:` block of the source files it covers (a file, or a folder ending in `/**`; a spec with
  nothing to list writes `// ci-covers: none`), and a changed file selects the specs that list it. A
  CANopen file no spec lists runs its whole set: the slave specs (`e2e/canopen-slave-*.spec.ts`) for
  the slave server page, `slave.ts` and their tests, the master specs for the other CANopen files, both
  for a CANopen file the slave code imports (`--shared` lists them). A spec or its baseline images run
  that spec, an e2e helper the specs that import it, an e2e fixture the specs that name it, and the
  dependencies, the Playwright configuration and the CANopen UI workflow and scripts everything.
  `e2e/canopen-offline-build.spec.ts` runs whenever anything runs. A missing or stale `ci-covers`
  block fails the job (`node .github/scripts/canopen-ui-select.mjs --check`). When a push to a pull
  request changes only specs or baselines, the base has not moved and the previous run left its
  selection, the run takes only those specs and the ones that failed before. Pushes to `canopen`,
  upstream sync pull requests and runs started by hand run every spec. More than 12 specs run in
  three shards (`CANopen UI shard i/n`); the required `CANopen UI tests` job merges them. With nothing
  to run it passes within seconds. It builds the app on `ubuntu-24.04` with
  `.github/scripts/canopen-ui-build.sh` (production mode without minification, source maps or module
  concatenation, about a minute instead of six) and runs the tests under `xvfb`. The screenshots go to
  the `ci-screenshots` branch and one comment on the pull request, updated on each run: the specs that
  ran, then the screenshots of the specs the change chose, with the others in a collapsed list.
- Key views of the device editor and the slave server page are compared with the baselines in
  `e2e/<spec>-snapshots/` (`keyView` in `e2e/helpers/canopen-shots.ts`), in CI only, because the
  baselines are Linux renderings. A view that differs does not fail its test: it is recorded under
  `test-results/canopen-key-views/` and the `CANopen UI tests` job fails at its end, and the comment
  shows the baseline, the new image and the difference. For an intended change, take the new images
  from the run's `canopen-ui-results` artifact (`<view>-actual.png`), save them as
  `e2e/<spec>-snapshots/<view>-chromium-linux.png` and commit.
- Main CI (`.github/workflows/ci.yml`) also runs on pushes to `canopen`. Its unit tests run in three
  Jest shards, and `Unit Tests + Coverage` merges their coverage and checks the floors of
  `jest.config.json` (`.github/scripts/coverage-merge.mjs`). A push to a pull request that changes
  only files under `e2e/`, on an unchanged base after a passing run, skips its jobs like a docs-only
  change.
- `e2e/canopen-commissioning.spec.ts` opens device commissioning from the File menu against the fake
  runtime: taking over the kept network, Find, a new node ID over LSS and a reset, Save to device
  with the retry in pre-operational, and Add to project.
- `e2e/layout-canopen-online.spec.ts` (local only, outside the CI glob) takes screenshots of the Online
  tab at a wide and a narrow window for a layout review, into `SCREENSHOT_DIR`.
  The runtime fork's CI builds `e2e/fixtures/canopen-generic-io/` with the editor CLI and runs it
  against a simulated node on a virtual CAN bus, and runs `e2e/fixtures/canopen-plc-blocks/`, a
  program that calls every block, against the same node across PLC stops and starts. It also runs
  `e2e/fixtures/canopen-slave/` as a CANopen slave under a master played by a script on the bus,
  `e2e/fixtures/canopen-slave-lss/`, the same slave with LSS on. `e2e/fixtures/canopen-slave-blocks/` is a slave whose program uses the four slave
  blocks; the script raises and clears its emergency, has it leave and re-enter operational and
  stops the PLC with the NMT state on a PLC stop set (`slave-blocks-e2e-fixture.test.ts` checks the
  project and compiles its program).
- PLC blocks: the names and constants in
  `src/middleware/shared/utils/canopen/__tests__/plc-names.test.ts`, the library build in
  `src/backend/shared/canopen/__tests__/build-library.test.ts` (it also fails while the committed
  archive is stale), the shipped libraries in the library manager's tests and the auto-enable in
  `src/frontend/store/__tests__/shared-slice.test.ts`.
