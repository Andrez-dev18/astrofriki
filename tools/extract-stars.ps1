param(
  [string]$Image = "assets/m30-screen.jpg",
  [string]$ColorImage = "assets/m30-large.jpg",
  [string]$Out = "js/m30-stars.js",
  [int]$MaxStars = 12000,
  [int]$MinLum = 86,
  [double]$MinDist = 2.45,
  [switch]$Probe
)

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$imgPath = Join-Path $root $Image
$colPath = Join-Path $root $ColorImage
$outPath = Join-Path $root $Out

$code = @"
using System;
using System.Collections.Generic;
using System.Drawing;
using System.Drawing.Imaging;
using System.Runtime.InteropServices;
using System.Text;

public static class StarExtractor3
{
    private class Rgb
    {
        public byte[] buf;
        public int stride;
        public int w;
        public int h;
        public int[] lum;
    }

    private static Rgb Load(string path)
    {
        Rgb img = new Rgb();
        using (Bitmap bmp = new Bitmap(path))
        {
            img.w = bmp.Width;
            img.h = bmp.Height;
            BitmapData data = bmp.LockBits(new Rectangle(0, 0, img.w, img.h), ImageLockMode.ReadOnly, PixelFormat.Format24bppRgb);
            img.buf = new byte[data.Stride * img.h];
            Marshal.Copy(data.Scan0, img.buf, 0, img.buf.Length);
            img.stride = data.Stride;
            bmp.UnlockBits(data);
        }
        img.lum = new int[img.w * img.h];
        for (int y = 0; y < img.h; y++)
        {
            int row = y * img.stride;
            int lo = y * img.w;
            for (int x = 0; x < img.w; x++)
            {
                int o = row + x * 3;
                int b = img.buf[o], g = img.buf[o + 1], r = img.buf[o + 2];
                img.lum[lo + x] = (r * 54 + g * 183 + b * 19) >> 8;
            }
        }
        return img;
    }

    public static string Run(string detPath, string colPath, int minLum, double minDist, int maxStars, int cols, int rows, out int detected, out string stats)
    {
        Rgb det = Load(detPath);
        Rgb col = Load(colPath);
        int W = det.w, H = det.h, stride = det.stride;
        int[] lum = det.lum;
        byte[] buf = det.buf;

        // 1) máximos locales 3x3 sobre la miniatura (buena distribución espacial y de brillo)
        List<int> cand = new List<int>();
        for (int y = 1; y < H - 1; y++)
        {
            for (int x = 1; x < W - 1; x++)
            {
                int i = y * W + x;
                int l = lum[i];
                if (l < minLum) continue;
                bool ok = true;
                for (int dy = -1; dy <= 1 && ok; dy++)
                {
                    int row = (y + dy) * W;
                    for (int dx = -1; dx <= 1; dx++)
                    {
                        if (dx == 0 && dy == 0) continue;
                        int j = row + x + dx;
                        int ln = lum[j];
                        if (ln > l || (ln == l && j < i)) { ok = false; break; }
                    }
                }
                if (ok) cand.Add(i);
            }
        }
        cand.Sort(delegate(int a, int b)
        {
            int d = lum[b].CompareTo(lum[a]);
            return d != 0 ? d : a.CompareTo(b);
        });

        // 2) NMS por distancia
        List<int> accepted = new List<int>(maxStars);
        double d2 = minDist * minDist;
        for (int k = 0; k < cand.Count && accepted.Count < maxStars; k++)
        {
            int i = cand[k];
            int cx = i % W, cy = i / W;
            bool ok = true;
            for (int m = 0; m < accepted.Count; m++)
            {
                int j = accepted[m];
                int dx = cx - (j % W), dy = cy - (j / W);
                if (dx * dx + dy * dy < d2) { ok = false; break; }
            }
            if (ok) accepted.Add(i);
        }

        long total = accepted.Count;
        List<byte> sb = new List<byte>((int)total * 9);
        double sumSat = 0, sumMag = 0, sumSize = 0;
        int warm = 0, cool = 0, neutral = 0;

        for (int k = 0; k < accepted.Count; k++)
        {
            int i = accepted[k];
            int cx = i % W, cy = i / W;

            // 3) centroide, tamaño y brillo en la miniatura (como en la versión 1)
            double sw = 0, sx = 0, sy = 0, sr = 0, sg = 0, sbl = 0;
            for (int dy = -2; dy <= 2; dy++)
            {
                for (int dx = -2; dx <= 2; dx++)
                {
                    int x = cx + dx, y = cy + dy;
                    if (x < 0 || y < 0 || x >= W || y >= H) continue;
                    int l = lum[y * W + x];
                    double w = l - 32.0;
                    if (w <= 0) continue;
                    int o = y * stride + x * 3;
                    sw += w;
                    sx += dx * w;
                    sy += dy * w;
                    sbl += buf[o] * w;
                    sg += buf[o + 1] * w;
                    sr += buf[o + 2] * w;
                }
            }
            if (sw <= 0) continue;

            double fx = Math.Max(-0.8, Math.Min(0.8, sx / sw));
            double fy = Math.Max(-0.8, Math.Min(0.8, sy / sw));
            double px = cx + fx;
            double py = cy + fy;
            double u = Math.Max(0.0, Math.Min(1.0, px / (W - 1)));
            double v = Math.Max(0.0, Math.Min(1.0, py / (H - 1)));

            double sizePx = 0.55 + 3.4 * Math.Sqrt(Math.Min(1.0, sw / 4200.0));
            double mag = Math.Min(1.0, Math.Max(0.06, Math.Pow(sw / 5200.0, 0.42)));

            // 4) color en alta resolución: halos coloreados alrededor del pico
            int W2 = col.w, H2 = col.h;
            int X = (int)Math.Round(u * (W2 - 1));
            int Y = (int)Math.Round(v * (H2 - 1));
            if (X < 6) X = 6;
            if (Y < 6) Y = 6;
            if (X > W2 - 7) X = W2 - 7;
            if (Y > H2 - 7) Y = H2 - 7;
            int peak = 0;
            for (int dy = -2; dy <= 2; dy++)
            {
                for (int dx = -2; dx <= 2; dx++)
                {
                    int x = X + dx, y = Y + dy;
                    if (x < 0 || y < 0 || x >= W2 || y >= H2) continue;
                    int l = col.lum[y * W2 + x];
                    if (l > peak) peak = l;
                }
            }
            double minL = Math.Max(22.0, peak * 0.16);
            double swAll = 0, srAll = 0, sgAll = 0, sbAll = 0;
            double swCol = 0, srCol = 0, sgCol = 0, sbCol = 0;
            for (int dy = -5; dy <= 5; dy++)
            {
                int y = Y + dy;
                if (y < 0 || y >= H2) continue;
                for (int dx = -5; dx <= 5; dx++)
                {
                    if (dx * dx + dy * dy > 25) continue;
                    int x = X + dx;
                    if (x < 0 || x >= W2) continue;
                    int l = col.lum[y * W2 + x];
                    if (l < minL) continue;
                    double w = l - minL + 6.0;
                    int o = y * col.stride + x * 3;
                    int b = col.buf[o], g = col.buf[o + 1], r = col.buf[o + 2];
                    swAll += w;
                    srAll += r * w;
                    sgAll += g * w;
                    sbAll += b * w;
                    int mx = Math.Max(r, Math.Max(g, b));
                    int mn = Math.Min(r, Math.Min(g, b));
                    double satPix = mx > 0 ? (mx - mn) / (double)mx : 0;
                    double cw = w * satPix * satPix;
                    swCol += cw;
                    srCol += r * cw;
                    sgCol += g * cw;
                    sbCol += b * cw;
                }
            }
            double cr, cg, cb;
            if (swAll <= 0)
            {
                cr = sr / sw; cg = sg / sw; cb = sbl / sw;
            }
            else if (swCol > swAll * 0.055)
            {
                cr = srCol / swCol;
                cg = sgCol / swCol;
                cb = sbCol / swCol;
            }
            else
            {
                cr = srAll / swAll;
                cg = sgAll / swAll;
                cb = sbAll / swAll;
            }
            double mx2 = Math.Max(1.0, Math.Max(cr, Math.Max(cg, cb)));
            cr = Math.Min(255.0, cr * 255.0 / mx2);
            cg = Math.Min(255.0, cg * 255.0 / mx2);
            cb = Math.Min(255.0, cb * 255.0 / mx2);

            int u16 = (int)Math.Round(u * 65535.0);
            int v16 = (int)Math.Round(v * 65535.0);
            sb.Add((byte)(u16 & 255));
            sb.Add((byte)(u16 >> 8));
            sb.Add((byte)(v16 & 255));
            sb.Add((byte)(v16 >> 8));
            sb.Add((byte)Math.Round(Math.Max(0.0, Math.Min(1.0, sizePx / 5.0)) * 255.0));
            sb.Add((byte)Math.Round(mag * 255.0));
            sb.Add((byte)Math.Round(cr));
            sb.Add((byte)Math.Round(cg));
            sb.Add((byte)Math.Round(cb));

            double sat = (Math.Max(cr, Math.Max(cg, cb)) - Math.Min(cr, Math.Min(cg, cb))) / 255.0;
            sumSat += sat;
            sumMag += mag;
            sumSize += sizePx;
            if (cr > cb * 1.08 && cr >= cg * 0.96) warm++;
            else if (cb > cr * 1.08) cool++;
            else neutral++;
        }
        int n = sb.Count / 9;

        // 5) rejilla 64x56 desde la imagen grande: densidad + color ponderado por luz
        int W3 = col.w, H3 = col.h;
        double[] gw2 = new double[cols * rows];
        double[] gr = new double[cols * rows];
        double[] gg = new double[cols * rows];
        double[] gb = new double[cols * rows];
        double maxAvg = 0;
        for (int gy = 0; gy < rows; gy++)
        {
            int y0 = gy * H3 / rows, y1 = (gy + 1) * H3 / rows;
            for (int gx = 0; gx < cols; gx++)
            {
                int x0 = gx * W3 / cols, x1 = (gx + 1) * W3 / cols;
                double sumLum = 0, swc = 0, s1 = 0, s2 = 0, s3 = 0;
                int cnt = 0;
                for (int y = y0; y < y1; y++)
                {
                    int row = y * W3;
                    for (int x = x0; x < x1; x++)
                    {
                        int l = col.lum[row + x];
                        sumLum += l;
                        cnt++;
                        double w = l - 20.0;
                        if (w <= 0) continue;
                        int o = y * col.stride + x * 3;
                        swc += w;
                        s3 += col.buf[o] * w;
                        s2 += col.buf[o + 1] * w;
                        s1 += col.buf[o + 2] * w;
                    }
                }
                int gi = gy * cols + gx;
                double avg = sumLum / Math.Max(1, cnt);
                gw2[gi] = avg;
                if (avg > maxAvg) maxAvg = avg;
                if (swc > 0)
                {
                    gr[gi] = s1 / swc;
                    gg[gi] = s2 / swc;
                    gb[gi] = s3 / swc;
                }
            }
        }
        List<byte> gbBytes = new List<byte>(cols * rows * 4);
        for (int gi = 0; gi < cols * rows; gi++)
        {
            double wgt = maxAvg > 0 ? gw2[gi] / maxAvg : 0;
            wgt = Math.Pow(wgt, 0.58);
            gbBytes.Add((byte)Math.Round(Math.Max(0.0, Math.Min(1.0, wgt)) * 255.0));
            double r = gr[gi], g = gg[gi], b = gb[gi];
            double mx = Math.Max(12.0, Math.Max(r, Math.Max(g, b)));
            gbBytes.Add((byte)Math.Max(0, Math.Min(255, Math.Round(r * 255.0 / mx))));
            gbBytes.Add((byte)Math.Max(0, Math.Min(255, Math.Round(g * 255.0 / mx))));
            gbBytes.Add((byte)Math.Max(0, Math.Min(255, Math.Round(b * 255.0 / mx))));
        }

        detected = n;
        stats = "found=" + n + " candidates=" + cand.Count +
            " avgSat=" + (n > 0 ? sumSat / n : 0).ToString("F3") +
            " avgMag=" + (n > 0 ? sumMag / n : 0).ToString("F3") +
            " avgSizePx=" + (n > 0 ? sumSize / n : 0).ToString("F2") +
            " warm=" + (100.0 * warm / Math.Max(1, n)).ToString("F1") + "% cool=" + (100.0 * cool / Math.Max(1, n)).ToString("F1") +
            "% neutral=" + (100.0 * neutral / Math.Max(1, n)).ToString("F1") + "%";

        string json = "{\"w\":" + col.w + ",\"h\":" + col.h + ",\"count\":" + n + ",\"cols\":" + cols + ",\"rows\":" + rows +
            ",\"stars\":\"" + Convert.ToBase64String(sb.ToArray()) + "\",\"grid\":\"" + Convert.ToBase64String(gbBytes.ToArray()) + "\"}";
        return json;
    }
}
"@

if (-not ([System.Management.Automation.PSTypeName]'StarExtractor3').Type) {
  Add-Type -TypeDefinition $code -ReferencedAssemblies @("System.dll", "System.Core.dll", "System.Drawing.dll") -Language CSharp
}

$detected = 0
$stats = ""
$sw = [System.Diagnostics.Stopwatch]::StartNew()
$json = [StarExtractor3]::Run($imgPath, $colPath, $MinLum, $MinDist, $MaxStars, 64, 56, [ref]$detected, [ref]$stats)
$sw.Stop()
Write-Output ("$stats  tiempo=$([math]::Round($sw.Elapsed.TotalSeconds,1))s")

if ($Probe) { return }

$data = $json | ConvertFrom-Json
$content = @"
/* Generado automáticamente por tools/extract-stars.ps1 a partir de assets/m30-screen.jpg (detección)
   y assets/m30-large.jpg (color y rejilla). catálogo de estrellas de Hubble M30 + mapa de densidad/color 64 x 56.
   No editar a mano: vuelve a ejecutar el script si cambias la imagen o los parámetros. */
window.M30_STARS_DATA = {
  w: $($data.w),
  h: $($data.h),
  count: $($data.count),
  cols: $($data.cols),
  rows: $($data.rows),
  stars: "$($data.stars)",
  grid: "$($data.grid)"
};
"@
[System.IO.File]::WriteAllText($outPath, $content, (New-Object System.Text.UTF8Encoding($false)))
$sizeKb = [math]::Round((Get-Item $outPath).Length / 1KB, 1)
Write-Output "escrito $outPath ($sizeKb KB, $($data.count) estrellas)"
