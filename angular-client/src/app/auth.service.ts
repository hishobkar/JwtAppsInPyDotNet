import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

export interface Backend {
  id: 'fastapi' | 'dotnet';
  label: string;
  url: string;
}

export const BACKENDS: Backend[] = [
  { id: 'fastapi', label: 'Python FastAPI', url: 'http://localhost:8000' },
  { id: 'dotnet', label: '.NET 11', url: 'http://localhost:5000' },
];

interface LoginResponse {
  access_token: string;
  token_type: string;
  expires_in: number;
}

const STORAGE_KEY = 'jwt-demo-token';

/** base64url -> JSON object (this is all "decoding" a JWT is: no secret needed!) */
export function decodePart(part: string): Record<string, unknown> | null {
  try {
    const b64 = part.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(part.length / 4) * 4, '=');
    const bytes = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return null;
  }
}

function encodePart(obj: unknown): string {
  const bytes = new TextEncoder().encode(JSON.stringify(obj));
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private http = inject(HttpClient);

  /** The raw token string. Stored in localStorage so a page refresh keeps you "logged in". */
  readonly token = signal<string | null>(localStorage.getItem(STORAGE_KEY));
  /** Demo switch: lets you call protected endpoints WITHOUT the header to see the 401. */
  readonly sendToken = signal(true);

  readonly parts = computed(() => this.token()?.split('.') ?? []);
  readonly header = computed(() => (this.parts()[0] ? decodePart(this.parts()[0]) : null));
  readonly payload = computed(() => (this.parts()[1] ? decodePart(this.parts()[1]) : null));

  async login(backend: Backend, username: string, password: string): Promise<void> {
    const res = await firstValueFrom(
      this.http.post<LoginResponse>(`${backend.url}/auth/login`, { username, password }),
    );
    this.setToken(res.access_token);
  }

  logout(): void {
    this.setToken(null);
  }

  /**
   * Change the payload (e.g. role -> "admin") but keep the OLD signature.
   * The server recomputes the signature with its secret, it won't match -> 401.
   */
  tamper(): void {
    const [h, p, s] = this.parts();
    const payload = { ...(this.payload() ?? {}), role: 'admin', name: 'Hacker' };
    if (h && p && s) this.setToken(`${h}.${encodePart(payload)}.${s}`);
  }

  private setToken(token: string | null): void {
    this.token.set(token);
    if (token) localStorage.setItem(STORAGE_KEY, token);
    else localStorage.removeItem(STORAGE_KEY);
  }
}
