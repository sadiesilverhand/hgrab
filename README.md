# hgrab
a tiny util to download and install neatly named files from hshop

supports base game, updates, dlc & nds games

## usage

```bash
hgrab https://hshop.erista.me/t/861 
```

```bash
hgrab https://download4.erista.me/content/861?token=...
```

(supports both page and direct file)

## developer
to install dependencies:

```bash
bun install
```

To run:

```bash
bun run index.ts
```

To install:

```bash
chmod +x ./build.sh
./build.sh
```

## dependencies (system agnostic)
`custominstall`  
`YANBF` (https://github.com/YANBForwarder/YANBF)  
in the case of yanbf, ensure the `generator` binary is in your PATH as `yanbf`, or set the YANBF_BINARY env to its location

## notes 
i would prefer to use something more usage agnostic and easier to bundle than yanbf, but it's the simplest solution for now  
hgrab currently does not support disabling forwarder creation for nds games  
i would like to implement gba title support at some point, but without hshop hosting relevant files i think it's out of scope
also there's some support for tico on a modded switch (because i wanted it), exclusively for nds roms because installing CIAs is a pain in my ass and i'm not doing that
the captcha solver is kinda bulky so expect some usage unfortunately

## relevant repos
[NRT_Forwarder](https://github.com/RocketRobz/NTR_Forwarder)
[YANBF](https://github.com/YANBForwarder/YANBF)