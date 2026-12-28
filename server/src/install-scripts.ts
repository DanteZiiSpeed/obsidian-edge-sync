/**
 * Desktop one-line installer scripts served by Edge Sync Worker:
 * - GET /install.sh  (macOS & Linux POSIX sh)
 * - GET /install.ps1 (Windows PowerShell)
 *
 * Installs the latest GitHub Release into `<vault>/.obsidian/plugins/edge-sync/`,
 * safely migrates legacy `obsidian-edge-sync/data.json` if present, and merges
 * `"edge-sync"` into `community-plugins.json` (replacing any legacy `"obsidian-edge-sync"`
 * entry without overwriting other user plugins).
 */

import { GITHUB_REPO, PLUGIN_ID } from '@edge-sync/protocol';

export { GITHUB_REPO, PLUGIN_ID };
export const LEGACY_PLUGIN_ID = 'obsidian-edge-sync';
const RELEASE_BASE_URL = `https://github.com/${GITHUB_REPO}/releases/latest/download`;

export function renderInstallSh(): string {
  return `#!/bin/sh
set -eu

REPO="${GITHUB_REPO}"
PLUGIN_ID="${PLUGIN_ID}"
LEGACY_ID="${LEGACY_PLUGIN_ID}"
BASE_URL="${RELEASE_BASE_URL}"

printf "\\n=== Obsidian Edge Sync Installer ===\\n"

# Locate obsidian.json across macOS, Linux XDG, and Flatpak
OBSIDIAN_JSON=""
for candidate in \\
  "\${HOME}/Library/Application Support/obsidian/obsidian.json" \\
  "\${XDG_CONFIG_HOME:-\${HOME}/.config}/obsidian/obsidian.json" \\
  "\${HOME}/.var/app/md.obsidian.Obsidian/config/obsidian/obsidian.json"; do
  if [ -f "\$candidate" ]; then
    OBSIDIAN_JSON="\$candidate"
    break
  fi
done

VAULT_PATHS=""
if [ -n "\$OBSIDIAN_JSON" ]; then
  if command -v python3 >/dev/null 2>&1; then
    VAULT_PATHS=\$(python3 - "\$OBSIDIAN_JSON" <<'PY'
import json, sys, os
try:
    with open(sys.argv[1], "r", encoding="utf-8") as f:
        data = json.load(f)
    for v in (data.get("vaults") or {}).values():
        p = v.get("path")
        if p and os.path.isdir(p):
            print(p)
except Exception:
    pass
PY
)
  elif command -v node >/dev/null 2>&1; then
    VAULT_PATHS=\$(node -e '
const fs = require("fs");
try {
  const data = JSON.parse(fs.readFileSync(process.argv[1], "utf8"));
  for (const v of Object.values(data.vaults || {})) {
    if (v && v.path && fs.existsSync(v.path)) console.log(v.path);
  }
} catch (_) {}
' "\$OBSIDIAN_JSON")
  fi
fi

SELECTED_VAULT=""
COUNT=0
if [ -n "\$VAULT_PATHS" ]; then
  COUNT=\$(printf "%s\\n" "\$VAULT_PATHS" | sed '/^$/d' | wc -l | tr -d ' ')
fi

if [ "\$COUNT" -eq 1 ]; then
  SELECTED_VAULT=\$(printf "%s\\n" "\$VAULT_PATHS" | sed -n '1p')
  printf "Detected Obsidian vault: %s\\n" "\$SELECTED_VAULT"
elif [ "\$COUNT" -gt 1 ]; then
  printf "Detected multiple Obsidian vaults:\\n"
  IDX=1
  OLD_IFS=\$IFS
  IFS='
'
  for vp in \$VAULT_PATHS; do
    [ -z "\$vp" ] && continue
    printf "  [%d] %s\\n" "\$IDX" "\$vp"
    IDX=\$((IDX + 1))
  done
  IFS=\$OLD_IFS
  printf "Select vault number [1-%d]: " "\$COUNT"
  if [ -r /dev/tty ]; then
    read -r CHOICE < /dev/tty
  else
    CHOICE=1
  fi
  SELECTED_VAULT=\$(printf "%s\\n" "\$VAULT_PATHS" | sed -n "\${CHOICE}p")
fi

if [ -z "\$SELECTED_VAULT" ]; then
  printf "Could not auto-detect an Obsidian vault. Enter your vault folder path: "
  if [ -r /dev/tty ]; then
    read -r SELECTED_VAULT < /dev/tty
  else
    printf "\\nError: No interactive terminal available to select vault path.\\n" >&2
    exit 1
  fi
fi

if [ ! -d "\$SELECTED_VAULT" ]; then
  printf "Error: Vault directory does not exist: %s\\n" "\$SELECTED_VAULT" >&2
  exit 1
fi

PLUGIN_DIR="\${SELECTED_VAULT}/.obsidian/plugins/\${PLUGIN_ID}"
LEGACY_DIR="\${SELECTED_VAULT}/.obsidian/plugins/\${LEGACY_ID}"
mkdir -p "\$PLUGIN_DIR"

# Backward-compatible config migration from legacy obsidian-edge-sync directory
if [ -f "\${LEGACY_DIR}/data.json" ] && [ ! -f "\${PLUGIN_DIR}/data.json" ]; then
  cp "\${LEGACY_DIR}/data.json" "\${PLUGIN_DIR}/data.json"
  printf "Migrated existing config from %s/data.json\\n" "\$LEGACY_ID"
fi

printf "Downloading latest release from %s ...\\n" "\$REPO"
for file in manifest.json main.js styles.css; do
  curl -fsSL "\${BASE_URL}/\${file}" -o "\${PLUGIN_DIR}/\${file}"
done

# Safely merge new plugin id into community-plugins.json and replace legacy id without overwriting existing plugins
COMMUNITY_JSON="\${SELECTED_VAULT}/.obsidian/community-plugins.json"
if command -v python3 >/dev/null 2>&1; then
  python3 - "\$COMMUNITY_JSON" "\$PLUGIN_ID" "\$LEGACY_ID" <<'PY'
import json, sys, os
path, pid, legacy = sys.argv[1], sys.argv[2], sys.argv[3]
items = []
if os.path.isfile(path):
    try:
        with open(path, "r", encoding="utf-8") as f:
            loaded = json.load(f)
        if isinstance(loaded, list):
            items = [x for x in loaded if isinstance(x, str) and x != legacy]
    except Exception:
        items = []
if pid not in items:
    items.append(pid)
with open(path, "w", encoding="utf-8") as f:
    json.dump(items, f, indent=2)
    f.write("\\n")
PY
elif command -v node >/dev/null 2>&1; then
  node -e '
const fs = require("fs");
const [p, pid, legacy] = process.argv.slice(1);
let list = [];
if (fs.existsSync(p)) {
  try {
    const parsed = JSON.parse(fs.readFileSync(p, "utf8"));
    if (Array.isArray(parsed)) list = parsed.filter((x) => typeof x === "string" && x !== legacy);
  } catch (_) {}
}
if (!list.includes(pid)) list.push(pid);
fs.writeFileSync(p, JSON.stringify(list, null, 2) + "\\n", "utf8");
' "\$COMMUNITY_JSON" "\$PLUGIN_ID" "\$LEGACY_ID"
else
  if [ ! -f "\$COMMUNITY_JSON" ]; then
    printf '[\\n  "%s"\\n]\\n' "\$PLUGIN_ID" > "\$COMMUNITY_JSON"
  elif ! grep -q "\"\${PLUGIN_ID}\"" "\$COMMUNITY_JSON"; then
    printf "Note: Please enable Edge Sync in Obsidian -> Settings -> Community Plugins.\\n"
  fi
fi

printf "\\nInstalled Edge Sync into: %s\\n" "\$PLUGIN_DIR"
printf "Next step: Restart (or reload) Obsidian, then click the pairing button in your browser.\\n\\n"
`;
}

export function renderInstallPs1(): string {
  return `$ErrorActionPreference = "Stop"

$Repo = "${GITHUB_REPO}"
$PluginId = "${PLUGIN_ID}"
$LegacyId = "${LEGACY_PLUGIN_ID}"
$BaseUrl = "${RELEASE_BASE_URL}"

Write-Host ""
Write-Host "=== Obsidian Edge Sync Installer ===" -ForegroundColor Cyan

$ObsidianJson = Join-Path $env:APPDATA "obsidian\\obsidian.json"
$Vaults = @()

if (Test-Path $ObsidianJson) {
  try {
    $Config = Get-Content -Path $ObsidianJson -Raw -Encoding UTF8 | ConvertFrom-Json
    if ($null -ne $Config.vaults) {
      foreach ($Prop in $Config.vaults.PSObject.Properties) {
        $VaultPath = $Prop.Value.path
        if ($VaultPath -and (Test-Path $VaultPath -PathType Container)) {
          $Vaults += $VaultPath
        }
      }
    }
  } catch {
    # Fall back to manual prompt
  }
}

$SelectedVault = $null
if ($Vaults.Count -eq 1) {
  $SelectedVault = $Vaults[0]
  Write-Host "Detected Obsidian vault: $SelectedVault"
} elseif ($Vaults.Count -gt 1) {
  Write-Host "Detected multiple Obsidian vaults:"
  for ($i = 0; $i -lt $Vaults.Count; $i++) {
    Write-Host ("  [{0}] {1}" -f ($i + 1), $Vaults[$i])
  }
  $Choice = Read-Host ("Select vault number [1-{0}]" -f $Vaults.Count)
  $Index = 0
  if ([int]::TryParse($Choice, [ref]$Index) -and $Index -ge 1 -and $Index -le $Vaults.Count) {
    $SelectedVault = $Vaults[$Index - 1]
  }
}

if (-not $SelectedVault) {
  $SelectedVault = Read-Host "Enter your Obsidian vault folder path"
}

if (-not (Test-Path $SelectedVault -PathType Container)) {
  Write-Error "Vault directory does not exist: $SelectedVault"
  exit 1
}

$ObsidianDir = Join-Path $SelectedVault ".obsidian"
$PluginDir = Join-Path $ObsidianDir ("plugins\\" + $PluginId)
$LegacyDir = Join-Path $ObsidianDir ("plugins\\" + $LegacyId)
New-Item -ItemType Directory -Force -Path $PluginDir | Out-Null

# Backward-compatible config migration from legacy obsidian-edge-sync directory
$LegacyData = Join-Path $LegacyDir "data.json"
$NewData = Join-Path $PluginDir "data.json"
if ((Test-Path $LegacyData) -and (-not (Test-Path $NewData))) {
  Copy-Item -Path $LegacyData -Destination $NewData
  Write-Host "Migrated existing config from $LegacyId\\data.json"
}

Write-Host "Downloading latest release from $Repo ..."
foreach ($File in @("manifest.json", "main.js", "styles.css")) {
  $Url = "$BaseUrl/$File"
  $Dest = Join-Path $PluginDir $File
  Invoke-WebRequest -Uri $Url -OutFile $Dest -UseBasicParsing
}

# Safely merge new plugin id into community-plugins.json and replace legacy id without overwriting existing plugins
$CommunityJson = Join-Path $ObsidianDir "community-plugins.json"
$PluginList = New-Object System.Collections.ArrayList
if (Test-Path $CommunityJson) {
  try {
    $Existing = Get-Content -Path $CommunityJson -Raw -Encoding UTF8 | ConvertFrom-Json
    if ($Existing -is [System.Array]) {
      foreach ($Item in $Existing) {
        if ($Item -is [string] -and $Item -ne $LegacyId -and -not $PluginList.Contains($Item)) {
          [void]$PluginList.Add($Item)
        }
      }
    }
  } catch {
    # Start fresh array if unreadable
  }
}

if (-not $PluginList.Contains($PluginId)) {
  [void]$PluginList.Add($PluginId)
}

$JsonOut = ConvertTo-Json -InputObject @($PluginList) -Depth 3
Set-Content -Path $CommunityJson -Value $JsonOut -Encoding UTF8

Write-Host ""
Write-Host "Installed Edge Sync into: $PluginDir" -ForegroundColor Green
Write-Host "Next step: Restart (or reload) Obsidian, then click the pairing button in your browser."
Write-Host ""
`;
}

export function installShResponse(): Response {
  return new Response(renderInstallSh(), {
    status: 200,
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

export function installPs1Response(): Response {
  return new Response(renderInstallPs1(), {
    status: 200,
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
