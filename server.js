const express = require("express");
const multer = require("multer");
const { chromium } = require("playwright");
const { spawn } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");

const app = express();
const PORT = process.env.PORT || 3000;
const OUTPUT_DIR = path.join(__dirname, "outputs");
fs.mkdirSync(OUTPUT_DIR, { recursive: true });

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024 }
});

app.use(express.static(path.join(__dirname, "public")));
app.use("/videos", express.static(OUTPUT_DIR));

const jobs = new Map();

function safeUnlink(file) {
  try { if (file && fs.existsSync(file)) fs.unlinkSync(file); } catch {}
}

function renderMp4(html, settings, audioBuffer, jobId) {
  return new Promise(async (resolve, reject) => {
    let browser;
    let ffmpeg;
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "html-video-"));
    const audioPath = audioBuffer ? path.join(tempDir, "audio-upload") : null;
    const outputPath = path.join(OUTPUT_DIR, `${jobId}.mp4`);

    try {
      if (audioBuffer) fs.writeFileSync(audioPath, audioBuffer);

      browser = await chromium.launch({ headless: true });
      const page = await browser.newPage({
        viewport: { width: settings.width, height: settings.height },
        deviceScaleFactor: 1
      });

      page.on("pageerror", err => console.error("HTML page error:", err.message));
      await page.setContent(html, { waitUntil: "load", timeout: 30000 });
      await page.evaluate(() => document.fonts && document.fonts.ready);
      await page.waitForTimeout(500);

      const ffArgs = [
        "-y",
        "-f", "image2pipe",
        "-vcodec", "png",
        "-framerate", String(settings.fps),
        "-i", "pipe:0"
      ];

      if (audioPath) {
        ffArgs.push("-stream_loop", "-1", "-i", audioPath);
      }

      ffArgs.push(
        "-t", String(settings.duration),
        "-r", String(settings.fps),
        "-an"
      );

      // Remove the accidental -an when audio is supplied; otherwise produce silent MP4.
      if (audioPath) {
        ffArgs.pop();
        ffArgs.push(
          "-map", "0:v:0", "-map", "1:a:0",
          "-c:a", "aac", "-b:a", "192k",
          "-shortest"
        );
      }

      ffArgs.push(
        "-c:v", "libx264",
        "-preset", "veryfast",
        "-crf", "20",
        "-pix_fmt", "yuv420p",
        "-movflags", "+faststart",
        outputPath
      );

      ffmpeg = spawn("ffmpeg", ffArgs, { stdio: ["pipe", "ignore", "pipe"] });
      let ffmpegError = "";
      ffmpeg.stderr.on("data", d => { ffmpegError += d.toString(); });

      const ffmpegDone = new Promise((res, rej) => {
        ffmpeg.on("error", rej);
        ffmpeg.on("close", code => code === 0 ? res() : rej(new Error(ffmpegError.slice(-3000) || `FFmpeg exited ${code}`)));
      });

      const totalFrames = settings.duration * settings.fps;
      jobs.get(jobId).status = "rendering";

      for (let frame = 0; frame < totalFrames; frame++) {
        if (jobs.get(jobId)?.cancelled) throw new Error("Rendering dibatalkan.");
        // Set virtual animation time for CSS/JS animation libraries that use this hook.
        await page.evaluate(({ frame, fps }) => {
          window.__HTML_VIDEO_FRAME__ = frame;
          window.__HTML_VIDEO_TIME__ = frame / fps;
          window.dispatchEvent(new CustomEvent("html-video-frame", {
            detail: { frame, time: frame / fps, fps }
          }));
        }, { frame, fps: settings.fps });

        const png = await page.screenshot({ type: "png", animations: "allow" });
        if (!ffmpeg.stdin.write(png)) {
          await new Promise(resolveDrain => ffmpeg.stdin.once("drain", resolveDrain));
        }
        const job = jobs.get(jobId);
        if (job) job.progress = Math.round(((frame + 1) / totalFrames) * 100);
      }

      ffmpeg.stdin.end();
      await ffmpegDone;
      await browser.close();
      browser = null;
      jobs.get(jobId).status = "done";
      resolve(outputPath);
    } catch (err) {
      if (ffmpeg && !ffmpeg.killed) ffmpeg.kill("SIGKILL");
      if (browser) await browser.close().catch(() => {});
      safeUnlink(outputPath);
      reject(err);
    } finally {
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  });
}

app.post("/api/render", upload.fields([
  { name: "audio", maxCount: 1 }
]), async (req, res) => {
  const html = req.body.html;
  if (typeof html !== "string" || !html.trim()) {
    return res.status(400).json({ error: "Kode HTML tidak boleh kosong." });
  }

  const width = Number(req.body.width || 1920);
  const height = Number(req.body.height || 1080);
  const fps = Number(req.body.fps || 30);
  const duration = Number(req.body.duration || 5);

  if (![1280, 1920, 3840].includes(width) ||
      ![720, 1080, 2160].includes(height) ||
      ![24, 30, 60].includes(fps) ||
      !Number.isFinite(duration) || duration < 1 || duration > 60) {
    return res.status(400).json({ error: "Pengaturan tidak valid. Durasi maksimal 60 detik." });
  }

  const id = crypto.randomUUID();
  jobs.set(id, { status: "queued", progress: 0, cancelled: false });

  res.json({ jobId: id });

  try {
    const audio = req.files?.audio?.[0]?.buffer || null;
    await renderMp4(html, { width, height, fps, duration }, audio, id);
  } catch (err) {
    console.error(err);
    const job = jobs.get(id);
    if (job) {
      job.status = "error";
      job.error = err.message.includes("spawn ffmpeg")
        ? "FFmpeg tidak ditemukan. Install FFmpeg dan pastikan tersedia di PATH."
        : err.message;
    }
  }
});

app.get("/api/jobs/:id", (req, res) => {
  const job = jobs.get(req.params.id);
  if (!job) return res.status(404).json({ error: "Job tidak ditemukan." });
  res.json({
    status: job.status,
    progress: job.progress,
    error: job.error,
    videoUrl: job.status === "done" ? `/videos/${req.params.id}.mp4` : null
  });
});

app.listen(PORT, () => {
  console.log(`HTML to Video Studio PRO: http://localhost:${PORT}`);
});
