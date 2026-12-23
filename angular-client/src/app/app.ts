import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { JsonPipe } from '@angular/common';
import { firstValueFrom } from 'rxjs';
import { AuthService, BACKENDS, Backend } from './auth.service';

interface LogEntry {
  time: string;
  method: string;
  url: string;
  sentToken: boolean;
  status: number;
  body: unknown;
}

@Component({
  selector: 'app-root',
  imports: [FormsModule, JsonPipe],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {
  readonly auth = inject(AuthService);
  private http = inject(HttpClient);

  readonly backends = BACKENDS;
  loginBackend: Backend = BACKENDS[0];
  apiBackend: Backend = BACKENDS[0];
  username = 'alice';
  password = 'password123';

  readonly loginError = signal<string | null>(null);
  readonly log = signal<LogEntry[]>([]);

  // ticking clock for the expiry countdown
  private readonly now = signal(Date.now() / 1000);
  readonly secondsLeft = computed(() => {
    const exp = this.auth.payload()?.['exp'];
    return typeof exp === 'number' ? Math.max(0, Math.floor(exp - this.now())) : null;
  });

  constructor() {
    const id = setInterval(() => this.now.set(Date.now() / 1000), 1000);
    inject(DestroyRef).onDestroy(() => clearInterval(id));
  }

  async login(): Promise<void> {
    this.loginError.set(null);
    try {
      await this.auth.login(this.loginBackend, this.username, this.password);
    } catch (e) {
      const err = e as HttpErrorResponse;
      this.loginError.set(err.status === 0
        ? `Cannot reach ${this.loginBackend.url} - is the backend running?`
        : err.error?.detail ?? err.message);
    }
  }

  async call(path: string): Promise<void> {
    const url = `${this.apiBackend.url}${path}`;
    const sentToken = !!this.auth.token() && this.auth.sendToken();
    let status: number;
    let body: unknown;
    try {
      body = await firstValueFrom(this.http.get(url));
      status = 200;
    } catch (e) {
      const err = e as HttpErrorResponse;
      status = err.status;
      body = err.status === 0 ? 'Network error - is the backend running?' : err.error;
    }
    const entry: LogEntry = { time: new Date().toLocaleTimeString(), method: 'GET', url, sentToken, status, body };
    this.log.update(l => [entry, ...l].slice(0, 20));
  }

  formatTime(epoch: unknown): string {
    return typeof epoch === 'number' ? new Date(epoch * 1000).toLocaleTimeString() : '-';
  }
}
