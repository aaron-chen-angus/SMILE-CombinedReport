# Regenerates the synthetic detail-tab fixtures (fa_emotions.csv, plr_traces.csv, pd_timeseries.csv).
# Linked to fixture person "Dev Kumar" (FA/PLR/PD rows in fa.csv, plr.csv, pd.csv) via the fallback keys
# (timestamp + name), plus one unlinked group per tab. Run: powershell -ExecutionPolicy Bypass -File tests/fixtures/make-detail-fixtures.ps1
$out = $PSScriptRoot
$inv = [Globalization.CultureInfo]::InvariantCulture
function F($v, $dp) { if ($null -eq $v) { '' } else { ([math]::Round($v, $dp)).ToString($inv) } }

# ---------- FA Emotions ----------
$labels = @{ P1 = 'Rest'; P2 = 'Brow raise'; P3 = 'Gentle eye closure'; P4 = 'Tight eye closure'; P5 = 'Smile (teeth)'; P6 = 'Pucker'; P7 = 'Snarl'; P8 = 'Natural smile'; P9 = 'Rest (end)' }
# neutral, happy, sad, angry, fearful, disgusted, surprised (percent)
$prof = [ordered]@{
  P1 = @(86, 4, 5, 2, 1, 1, 1); P2 = @(40, 3, 4, 2, 6, 2, 43); P3 = @(78, 2, 12, 3, 2, 2, 1); P4 = @(35, 2, 10, 25, 3, 23, 2)
  P5 = @(8, 86, 1, 1, 1, 1, 2); P6 = @(62, 6, 8, 6, 4, 8, 6); P7 = @(20, 5, 5, 18, 4, 46, 2); P8 = @(15, 80, 1, 1, 1, 0, 2); P9 = @(88, 5, 3, 1, 1, 1, 1)
}
$keys = 'neutral', 'happy', 'sad', 'angry', 'fearful', 'disgusted', 'surprised'
$fa = foreach ($ph in $prof.Keys) {
  $p = $prof[$ph]; $di = 0
  for ($i = 1; $i -lt $p.Count; $i++) { if ($p[$i] -gt $p[$di]) { $di = $i } }
  $o = [ordered]@{ submitted_at = ''; M03_timestamp = '2026-11-27T09:18:00+08:00'; participant_name = 'Dev Kumar'; phase = $ph; phase_label = $labels[$ph]; n_samples = 25 }
  for ($i = 0; $i -lt 7; $i++) { $o["$($keys[$i])_pct"] = $p[$i] }
  $o.dominant = $keys[$di]; $o.dominant_pct = [math]::Min(100, $p[$di] + 6)
  [pscustomobject]$o
}
$fa += [pscustomobject]([ordered]@{ submitted_at = '2026-11-20T01:00:00.000Z'; M03_timestamp = '2026-11-20T09:00:00+08:00'; participant_name = 'Nobody Here'; phase = 'P1'; phase_label = 'Rest'; n_samples = 10; neutral_pct = 90; happy_pct = 2; sad_pct = 2; angry_pct = 2; fearful_pct = 2; disgusted_pct = 1; surprised_pct = 1; dominant = 'neutral'; dominant_pct = 100 })
$fa | Export-Csv -Path (Join-Path $out 'fa_emotions.csv') -NoTypeInformation -Encoding UTF8

# ---------- PLR Traces (Dev's latest attempt: createdAt 2026-11-27T01:34:02.000Z) ----------
function Pupil($t, $base, $min, $lat, $tau, $stim, $redil) {
  if ($t -lt $lat) { return $base }
  if ($t -lt $stim) { return $min + ($base - $min) * [math]::Exp(-($t - $lat) / $tau) }
  $atOff = $min + ($base - $min) * [math]::Exp(-($stim - $lat) / $tau)
  return $atOff + ($base * 0.92 - $atOff) * (1 - [math]::Exp(-($t - $stim) / $redil))
}
$plr = @()
foreach ($eye in 'right', 'left') {
  for ($t = -1000; $t -le 4450; $t += 50) {
    if ($eye -eq 'right') { $d = Pupil $t 6.4 5.6 380 520 2500 900 } else { $d = Pupil $t 5.0 3.4 240 260 2500 700 }
    $d += 0.04 * [math]::Sin($t / 70.0)
    $blink = ($eye -eq 'left' -and $t -ge 1600 -and $t -le 1700) -or ($eye -eq 'right' -and $t -ge 3100 -and $t -le 3150)
    $plr += [pscustomobject]([ordered]@{ createdAt = '2026-11-27T01:34:02.000Z'; testTakenAt = '2026-11-27T01:34:02.000Z'; name = 'Dev Kumar'; eye = $eye; t_ms = $t; diameter_mm = $(if ($blink) { '' } else { F $d 1 }); baselineMs = 1000; stimulusMs = 2500; redilationMs = 2000; eyeOrder = 'right,left' })
  }
}
$plr += [pscustomobject]([ordered]@{ createdAt = '2026-11-20T02:00:00.000Z'; testTakenAt = ''; name = 'Nobody Here'; eye = 'right'; t_ms = 0; diameter_mm = 5; baselineMs = 1000; stimulusMs = 2500; redilationMs = 2000; eyeOrder = 'right,left' })
$plr | Export-Csv -Path (Join-Path $out 'plr_traces.csv') -NoTypeInformation -Encoding UTF8

# ---------- PD TimeSeries (Dev: Test Date/Time 2026-11-27T01:43:00.000Z, no Assessment ID in fixture) ----------
$pd = @()
foreach ($arm in 'Left', 'Right') {
  for ($i = 0; $i -le 150; $i++) {
    $t = $i * 0.2
    $w = 0.002 * [math]::Sin($t * 3)
    if ($arm -eq 'Left') { $drift = 0.004 * ($t / 30) + $w; $palm = 3 * ($t / 30) + [math]::Sin($t); $elbow = -1.5 * ($t / 30); $curl = 0.05 * ($t / 30) }
    else { $drift = 0.022 * (1 - [math]::Exp(-$t / 8)) + $w; $palm = 11 * (1 - [math]::Exp(-$t / 10)) + [math]::Sin($t * 1.3); $elbow = -4 * ($t / 30); $curl = 0.18 * ($t / 30) }
    $gap = ($arm -eq 'Right' -and $t -ge 14 -and $t -le 15)
    $pd += [pscustomobject]([ordered]@{
        'Assessment ID' = ''; 'Participant Name' = 'Dev Kumar'; 'Test Date/Time' = '2026-11-27T01:43:00.000Z'; 'Arm' = $arm; 'Time (s)' = F $t 1
        'Wrist Drift (norm)' = F $drift 4; 'Palm Rotation (deg)' = $(if ($gap) { '' } else { F $palm 1 }); 'Elbow Flexion (deg)' = F $elbow 1
        'Arm-to-Torso (deg)' = F (2 * [math]::Sin($t / 5)) 1; 'Finger Curl' = $(if ($gap) { '' } else { F $curl 3 }); 'Finger Spread' = F (0.02 * [math]::Cos($t / 4)) 3
        'Wrist Tremor Amp' = F (0.08 + 0.01 * [math]::Sin($t)) 4; 'Elbow Drift (norm)' = F ($drift * 0.4) 4; 'Stability' = F (0.95 - 0.001 * $t) 3
      })
  }
}
$pd += [pscustomobject]([ordered]@{ 'Assessment ID' = 'zzz-unlinked'; 'Participant Name' = 'Nobody Here'; 'Test Date/Time' = '2026-11-20T02:00:00.000Z'; 'Arm' = 'Left'; 'Time (s)' = 0; 'Wrist Drift (norm)' = 0; 'Palm Rotation (deg)' = 0; 'Elbow Flexion (deg)' = 0; 'Arm-to-Torso (deg)' = 0; 'Finger Curl' = 0; 'Finger Spread' = 0; 'Wrist Tremor Amp' = 0; 'Elbow Drift (norm)' = 0; 'Stability' = 1 })
$pd | Export-Csv -Path (Join-Path $out 'pd_timeseries.csv') -NoTypeInformation -Encoding UTF8
"done fa=$($fa.Count) plr=$($plr.Count) pd=$($pd.Count)"
