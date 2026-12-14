# Open PLC Editor - IDE

> **CANopen edition.** This is an unofficial fork of the OpenPLC Editor that adds a CANopen device type.
> It is not made or supported by the upstream OpenPLC project.
>
> In a project you add a CANopen network and its nodes, import each node's EDS, map its PDO entries
> to PLC variables, set start-up SDOs and node options, and watch the nodes' status online. A CANopen
> slave server makes the runtime a CANopen device for another master. The
> project runs on the [OpenPLC Runtime (CANopen edition)](https://github.com/tonihoohoo/openplc-runtime-canopen),
> and the editor refuses to upload a CANopen project to a runtime without CANopen support. The fork
> also adds a few editor improvements; every difference from upstream is listed below.
>
> It installs as OpenPLC Editor (CANopen), beside an installed upstream OpenPLC Editor, and it offers updates from this fork's
> [releases](https://github.com/tonihoohoo/openplc-editor-canopen/releases) only. More:
> [docs/canopen.md](docs/canopen.md).

## Changes from upstream OpenPLC Editor

Everything not listed here works as in upstream OpenPLC Editor.

CANopen:

- CANopen network and nodes as a remote device, with PDO entries mapped to PLC variables: [docs/canopen.md](docs/canopen.md#using-it)
- CANopen pages mark the page unsaved at the first keystroke, commit the focused field on save, keep their changes in the undo history and restore the saved settings on Don't Save: [docs/canopen.md](docs/canopen.md#editing-and-saving)
- Nodes from EDS, DCF, XDD and XDC files with a CiA 306 / CiA 311 check, and export to EDS, DCF, XDD, XDC, DBC and HTML: [docs/canopen.md](docs/canopen.md#device-files)
- Node startup and supervision options, startup SDOs and their refusal policies: [docs/canopen.md](docs/canopen.md#startup-and-supervision-options)
- CANopen device commissioning (File menu), one device at a time with the PLC stopped: find the devices on the bus, set a node ID or bit rate over LSS (CiA 305), read and write objects, save to the device or restore its defaults, and add it to the project: [docs/canopen.md](docs/canopen.md#device-commissioning)
- Live status of the bus and the nodes while connected: [docs/canopen.md](docs/canopen.md#live-status)
- Online SDO and NMT tools, also while the PLC is stopped (on the network the runtime keeps on the bus, else in service mode opened by itself): [docs/canopen.md](docs/canopen.md#online-tools)
- The `canopen` function block library (CiA 405 names) for SDO, NMT and node control from the PLC program: [docs/canopen.md](docs/canopen.md#plc-function-blocks)
- Slave blocks for the PLC program: the slave's state, its own NMT state, the program's emergencies and the master's writes, and the slave's NMT state on a PLC stop: [docs/canopen.md](docs/canopen.md#plc-function-blocks)
- CANopen addresses from the central registry, up to the runtime's limit of 65536 per table: [docs/canopen.md](docs/canopen.md#addresses)
- CANopen master PDO entries split into bits: an UNSIGNED8/16/32 entry with a named BOOL `%IX`/`%QX` address per bit: [docs/canopen.md](docs/canopen.md#bits-of-a-pdo-entry)
- CANopen slave server: the runtime as a CANopen device with objects, PDOs, an EDS or XDD export and a Status tab that shows the running slave and what its master changed: [docs/canopen.md](docs/canopen.md#canopen-slave)
- LSS (CiA 305) in the CANopen slave: an LSS tool changes its node ID and bit rate: [docs/canopen.md](docs/canopen.md#lss)
- Store and restore of the CANopen slave's settings: a master saves its PDO, heartbeat and parameter settings with 0x1010 and removes them with 0x1011, with a Status card and Forget: [docs/canopen.md](docs/canopen.md#settings-a-master-saves)
- Up to 16 RPDOs and 16 TPDOs in the CANopen slave, each object placed in the PDO you choose, COB-IDs of PDO 5-16 given by the master or fixed, and an RPDO receive timeout: [docs/canopen.md](docs/canopen.md#canopen-slave)
- CANopen slave objects packed as 8 bits: one UNSIGNED8 on the bus, eight named BOOL addresses in the program: [docs/canopen.md](docs/canopen.md#objects-packed-as-8-bits)
- XDD details of the CANopen slave behind the Expert view: descriptions, units and scales, value meanings, groups, product text, characteristics and the hardware version 0x1009: [docs/canopen.md](docs/canopen.md#xdd-details-of-the-slave)
- Import of an EDS, DCF, XDD or XDC into the CANopen slave: replace the slave or add objects, with a list of what it cannot take: [docs/canopen.md](docs/canopen.md#importing-a-device-file-into-the-slave)
- Guided object numbers on the CANopen slave's Data tab: a group menu, a reason for each refused range, a warning for an object in the other direction's group and type limits as range hints: [docs/canopen.md](docs/canopen.md#canopen-slave)
- CANopen network, node and slave pages read-only during a debug session, like the editor's other pages; status, online tools and exports stay usable: [docs/canopen.md](docs/canopen.md#using-it)
- Upload refused to a runtime without CANopen support: [docs/canopen.md](docs/canopen.md#installing-a-release-and-the-runtime-check)
- A scissor lift example: four OpenPLC projects (a master and three slaves), a safety relay and an interactive machine panel on one simulated CAN bus: [examples/canopen/scissor-lift](examples/canopen/scissor-lift/README.md)

Editor:

- Function block calls from the variable table: drag a row by its `#` cell into the ST body, or "Insert call" in the variables code view: [docs/st-calls.md](docs/st-calls.md#inserting-a-call-for-an-instance)
- Call completion in ST for instances and functions, also single parameters added later: [docs/st-calls.md](docs/st-calls.md#call-completion)
- "Remove empty parameters" quick fix for calls: [docs/st-calls.md](docs/st-calls.md#remove-empty-parameters)
- A function block dragged from the library into ST gets its outputs too: [docs/st-calls.md](docs/st-calls.md#library-drop)
- Documentation in ST hovers and in the suggestion details: [docs/st-calls.md](docs/st-calls.md#documentation-in-st)
- Language server suggestions show their own icons (upstream showed most with the wrong icon): [docs/st-calls.md](docs/st-calls.md#suggestion-icons)
- A build includes only the C++ blocks of a library that the project uses (upstream builds every block of an enabled library): [docs/canopen.md](docs/canopen.md#plc-function-blocks)

Linux I/O:

- The `linux_io` function block library: GPIO inputs and outputs, hardware PWM and kernel driver values (temperatures, IIO sensors) of a Linux runtime device, with outputs off on a PLC stop: [docs/linux-io.md](docs/linux-io.md)

Releases:

- Releases, the update notice and the runtime's Change version dialog use this fork's releases: [docs/canopen-releases.md](docs/canopen-releases.md)
- The released editor is named OpenPLC Editor (CANopen), with its own app id and settings folder, so it installs and runs beside the upstream editor: [docs/canopen-releases.md](docs/canopen-releases.md#installing-beside-the-upstream-editor)

## Running a preview version

In order to run the development version, clone the repository, and install dependencies via `npm`, you need network access.

You'll need the following tools:

- [Git](https://git-scm.com/)
- [NodeJS](https://nodejs.org/en/download/), version `22.x`

### Step by step

- Clone the repository locally and go to the project folder.

```bash
git clone https://github.com/tonihoohoo/openplc-editor-canopen.git

cd openplc-editor-canopen
git checkout canopen
```

- Install the dependencies

```bash
npm install
```

`npm install` also fetches the pinned tools named in `binary-versions.json`: STruC++ (into `node_modules/strucpp`) and
the HMI widget libraries from [openplc-hmi-widgets](https://github.com/Autonomy-Logic/openplc-hmi-widgets) (into
`vendor/hmi-widgets/`, checked against the pinned SHA-256). `npm run setup:strucpp` and `npm run setup:hmi-widgets`
fetch each one again. To try a local build of openplc-hmi-widgets instead of the pinned release, point the setup at it:
`OPENPLC_HMI_WIDGETS_DIR=<openplc-hmi-widgets>/dist npm run setup:hmi-widgets`.

- Run the development script

```bash
npm run dev
```

### Running tests

```bash
npm run test         # Unit tests (Jest, with coverage)
npm run test:watch   # Unit tests in watch mode (no coverage)
npm run test:e2e     # End-to-end tests (Playwright, builds the app first)
```

## Releasing a New Version

Releases of this fork are tagged `v<upstream version>-canopen.<N>` and published by the **CANopen
release** workflow, see [docs/canopen-releases.md](docs/canopen-releases.md). Upstream's tag-driven
release flow is not used here.

## Documentation

The CANopen device type is described in [docs/canopen.md](docs/canopen.md). For everything else, see
the upstream [wiki](https://github.com/Autonomy-Logic/openplc-editor/wiki).

## Issues

Report problems with this fork on its [issues](https://github.com/tonihoohoo/openplc-editor-canopen/issues) page.

## License

The OpenPLC Editor is licensed under the GPLv3 (see [LICENSE](LICENSE)).

The baremetal runtime the editor builds into microcontroller firmware is dual-licensed: GPLv3 or a commercial licence. If you are using it in a commercial setting, you may need a commercial licence. Licences can be bought from the OpenPLC Editor (desktop or web) when you upload a program to the device.

The Contributor License Agreement in [CLA.md](CLA.md) applies to the upstream repository; this fork does not ask for one.

## Trademarks

OpenPLC Editor is developed and maintained by Autonomy Logic. The CANopen edition is an independent fork
and is not affiliated with or endorsed by Autonomy Logic. CANopen is a registered trademark of CAN in
Automation e.V.
