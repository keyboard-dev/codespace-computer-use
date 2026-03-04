import { spawn, ChildProcess, execSync } from 'child_process';
import path from 'path';
import fs from 'fs';

export interface DesktopConfig {
  displayNum?: number;
  resolution?: string;
  vncPort?: number;
  novncPort?: number;
  chromeUrl?: string;
}

export interface DesktopStatus {
  running: boolean;
  display: string;
  vncPort: number;
  novncPort: number;
  chromeUrl: string;
  novncUrl: string;
}

const DEFAULT_CONFIG: Required<DesktopConfig> = {
  displayNum: 99,
  resolution: '1920x1080x24',
  vncPort: 5900,
  novncPort: 6080,
  chromeUrl: 'https://www.google.com',
};

/**
 * Manages an XFCE desktop environment with Chrome browser,
 * accessible via VNC and noVNC.
 */
export class DesktopService {
  private config: Required<DesktopConfig>;
  private process: ChildProcess | null = null;
  private _running = false;

  constructor(config: DesktopConfig = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config };
  }

  get running(): boolean {
    return this._running;
  }

  /**
   * Check if the required desktop packages are installed.
   */
  isInstalled(): boolean {
    try {
      execSync('which Xvfb x11vnc startxfce4 websockify google-chrome', { stdio: 'pipe' });
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Install XFCE, Chrome, and VNC dependencies.
   * Requires root/sudo access.
   */
  async install(): Promise<void> {
    const scriptPath = path.resolve(__dirname, '../../scripts/install-desktop.sh');
    if (!fs.existsSync(scriptPath)) {
      throw new Error(`Install script not found: ${scriptPath}`);
    }

    console.log('Installing desktop environment (this may take a few minutes)...');
    return new Promise((resolve, reject) => {
      const proc = spawn('bash', [scriptPath], { stdio: 'inherit' });
      proc.on('exit', (code) => {
        if (code === 0) {
          console.log('Desktop environment installed successfully.');
          resolve();
        } else {
          reject(new Error(`Desktop install failed with exit code ${code}`));
        }
      });
      proc.on('error', reject);
    });
  }

  /**
   * Start the desktop environment with XFCE + Chrome + VNC/noVNC.
   */
  async start(): Promise<DesktopStatus> {
    if (this._running) {
      return this.getStatus();
    }

    if (!this.isInstalled()) {
      console.log('Desktop packages not found. Installing...');
      await this.install();
    }

    const scriptPath = path.resolve(__dirname, '../../scripts/start-desktop.sh');
    if (!fs.existsSync(scriptPath)) {
      throw new Error(`Start script not found: ${scriptPath}`);
    }

    return new Promise((resolve, reject) => {
      const args = [
        scriptPath,
        '--chrome-url', this.config.chromeUrl,
        '--vnc-port', String(this.config.vncPort),
        '--novnc-port', String(this.config.novncPort),
        '--resolution', this.config.resolution,
      ];

      const env = {
        ...process.env,
        DISPLAY: `:${this.config.displayNum}`,
        VNC_PORT: String(this.config.vncPort),
        NOVNC_PORT: String(this.config.novncPort),
        CHROME_URL: this.config.chromeUrl,
      };

      this.process = spawn('bash', args, { env, stdio: 'pipe', detached: false });

      let started = false;

      this.process.stdout?.on('data', (data) => {
        const output = data.toString();
        console.log(`[Desktop] ${output.trim()}`);

        // Detect when desktop is fully up
        if (!started && output.includes('Desktop environment is running')) {
          started = true;
          this._running = true;
          resolve(this.getStatus());
        }
      });

      this.process.stderr?.on('data', (data) => {
        const output = data.toString().trim();
        if (output) {
          console.error(`[Desktop] ${output}`);
        }
      });

      this.process.on('exit', (code) => {
        this._running = false;
        this.process = null;
        if (!started) {
          reject(new Error(`Desktop process exited with code ${code} before fully starting`));
        } else {
          console.log(`[Desktop] Process exited with code ${code}`);
        }
      });

      this.process.on('error', (err) => {
        this._running = false;
        this.process = null;
        if (!started) reject(err);
      });

      // Timeout if it doesn't start within 30 seconds
      setTimeout(() => {
        if (!started) {
          this._running = false;
          this.stop();
          reject(new Error('Desktop startup timed out after 30 seconds'));
        }
      }, 30000);
    });
  }

  /**
   * Stop the desktop environment.
   */
  async stop(): Promise<void> {
    if (this.process) {
      console.log('[Desktop] Stopping desktop environment...');
      this.process.kill('SIGTERM');
      await new Promise(resolve => setTimeout(resolve, 2000));
      if (this.process) {
        this.process.kill('SIGKILL');
      }
      this.process = null;
    }
    this._running = false;

    // Clean up any lingering processes
    try {
      execSync(`kill $(cat /tmp/.xvfb.pid 2>/dev/null) 2>/dev/null || true`, { stdio: 'pipe' });
      execSync(`kill $(cat /tmp/.x11vnc.pid 2>/dev/null) 2>/dev/null || true`, { stdio: 'pipe' });
      execSync(`kill $(cat /tmp/.websockify.pid 2>/dev/null) 2>/dev/null || true`, { stdio: 'pipe' });
      execSync(`kill $(cat /tmp/.xfce4-session.pid 2>/dev/null) 2>/dev/null || true`, { stdio: 'pipe' });
    } catch {
      // Ignore cleanup errors
    }
  }

  /**
   * Get current desktop status.
   */
  getStatus(): DesktopStatus {
    return {
      running: this._running,
      display: `:${this.config.displayNum}`,
      vncPort: this.config.vncPort,
      novncPort: this.config.novncPort,
      chromeUrl: this.config.chromeUrl,
      novncUrl: `http://localhost:${this.config.novncPort}/vnc.html`,
    };
  }
}
