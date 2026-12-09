---
name: profile-switch
description: Switch the active hardware profile in .local-voice-ai.toml
disable-model-invocation: true
---

# Profile Switch

Switch the active hardware profile written to `.local-voice-ai.toml` without running the interactive `run.py configure` wizard.

## Valid profiles

Profiles are defined in `local_voice_ai/profiles.json` under the `models` key. As of the current codebase they are:

| Profile | Label | Target memory |
|---|---|---|
| `lean` | Lean | 4.7 GiB |
| `compact` | Compact | 5.5 GiB |
| `balanced` | Balanced (larger context) | 6.5 GiB |
| `jetson-realtime` | Jetson Realtime | 4.7 GiB |

## Workflow

When this skill is invoked with `/profile-switch <name>`:

1. Read `local_voice_ai/profiles.json` and extract the keys under `"models"` to get the current list of valid profile names. Do not rely on the table above — always read the file.
2. Check that `$ARGUMENTS` matches one of those keys exactly (case-sensitive).
   - If it does not match, list the valid profile names and stop. Do not modify any file.
3. Read `.local-voice-ai.toml`.
   - If the file does not exist, create it with `version = 1` and the requested `profile` key only.
   - If the file already contains `profile = "..."`, replace that line with `profile = "<name>"`.
   - Preserve all other lines exactly as they are (version, detected_platform, detected_memory_gib, etc.).
4. Write the updated `.local-voice-ai.toml`.
5. Report the previous profile and the new profile to the user. Example:

   > Profile switched from `compact` to `balanced`. Restart `python -m local_voice_ai serve` for the change to take effect.

## Constraints

- Do not modify `local_voice_ai/profiles.json`.
- Do not run `run.py` or any Python process.
- Do not change `detected_platform`, `detected_memory_gib`, `version`, or any other key in `.local-voice-ai.toml`.
- If the requested profile is already active, say so and do not rewrite the file.
