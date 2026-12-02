import { spawn } from "node:child_process";
import { stdin, stdout } from "node:process";

const PREVIEW_NAME = "fix/consistent-mobile-ui-ux";
const PREVIEW_URL = "https://fix-consistent-mobile-ui-ux-toko-sakala.adizseptian.workers.dev";
const WORKER_NAME = "toko-sakala";

function readMaskedSecret() {
  return new Promise((resolve, reject) => {
    if (!stdin.isTTY || typeof stdin.setRawMode !== "function") {
      reject(new Error("Jalankan perintah ini langsung di terminal interaktif."));
      return;
    }

    let value = "";
    let finished = false;
    stdout.write("Masukkan KUNCI PEMILIK PREVIEW baru (input disembunyikan): ");
    stdin.setEncoding("utf8");
    stdin.setRawMode(true);
    stdin.resume();

    const finish = (error) => {
      if (finished) return;
      finished = true;
      stdin.removeListener("data", onData);
      stdin.setRawMode(false);
      stdin.pause();
      stdout.write("\n");
      if (error) reject(error);
      else resolve(value);
    };

    const onData = (chunk) => {
      for (const character of chunk) {
        if (character === "\u0003") return finish(new Error("Dibatalkan."));
        if (character === "\r" || character === "\n") return finish();
        if (character === "\u007f" || character === "\b") {
          if (value.length) {
            value = value.slice(0, -1);
            stdout.write("\b \b");
          }
          continue;
        }
        if (character >= " " && character !== "\u007f") {
          value += character;
          stdout.write("*");
        }
      }
    };

    stdin.on("data", onData);
  });
}

function runWranglerWithSecret(secret) {
  return new Promise((resolve, reject) => {
    const command = process.platform === "win32" ? "bunx.cmd" : "bunx";
    const args = [
      "wrangler", "preview", "secret", "put", "TOKO_OWNER_API_KEY",
      "--name", PREVIEW_NAME,
      "--worker-name", WORKER_NAME,
      "--message", "Repair Preview owner authentication"
    ];
    const child = spawn(command, args, {
      stdio: ["pipe", "inherit", "inherit"],
      shell: process.platform === "win32"
    });
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`Wrangler gagal (exit code ${code ?? "unknown"}).`));
    });
    child.stdin.end(secret + "\n");
  });
}

async function verifyOwnerLogin(secret) {
  const login = await fetch(`${PREVIEW_URL}/api/auth/session`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ apiKey: secret }),
    cache: "no-store"
  });
  const loginBody = await login.json().catch(() => ({}));

  if (login.status !== 200 || loginBody.ok !== true) {
    const reason = loginBody.error || `HTTP ${login.status}`;
    throw new Error(`Secret terpasang, tetapi login Preview ditolak: ${reason}. Periksa nama Preview dan ulangi sekali dengan kunci yang sama.`);
  }

  const setCookie = login.headers.get("set-cookie") || "";
  const cookie = setCookie.split(";")[0];
  if (!cookie.includes("__Host-toko_sakala_session=")) {
    throw new Error("Login menjawab sukses tetapi cookie sesi tidak ditemukan.");
  }

  const session = await fetch(`${PREVIEW_URL}/api/auth/session`, {
    headers: { cookie },
    cache: "no-store"
  });
  const sessionBody = await session.json().catch(() => ({}));
  if (session.status !== 200 || sessionBody.ok !== true) {
    throw new Error("Kunci diterima, tetapi verifikasi sesi gagal.");
  }

  const readiness = await fetch(`${PREVIEW_URL}/api/ready`, { cache: "no-store" });
  const readyBody = await readiness.json().catch(() => ({}));
  if (readiness.status !== 200 || readyBody.dependencies?.neon !== "connected" || readyBody.dependencies?.schema !== "ready") {
    throw new Error("Login berhasil, tetapi koneksi Neon Preview belum siap.");
  }
}

try {
  const secret = await readMaskedSecret();
  if (secret.length < 24) {
    throw new Error("Kunci terlalu pendek. Gunakan kunci Preview acak minimal 24 karakter.");
  }

  console.log("Memperbarui secret khusus Preview PR #7...");
  await runWranglerWithSecret(secret);

  console.log("Memverifikasi login dan sesi pada URL Preview...");
  await verifyOwnerLogin(secret);

  console.log("\nBERHASIL: kunci diterapkan dan login sudah terverifikasi.");
  console.log(`URL Preview: ${PREVIEW_URL}`);
  console.log("Nilai kunci tidak dicetak atau disimpan oleh skrip.");
} catch (error) {
  console.error(`\nGAGAL: ${error instanceof Error ? error.message : "Kesalahan tidak diketahui"}`);
  process.exitCode = 1;
}
