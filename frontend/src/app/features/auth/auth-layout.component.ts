import { ChangeDetectionStrategy, Component } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterOutlet } from '@angular/router';
import { LogoComponent } from '../../shared/components/ui.components';

/** Split screen: brand story and an illustrated Scam Shield explanation on the left, the form on the right. */
@Component({
  selector: 'app-auth-layout',
  imports: [RouterOutlet, MatIconModule, LogoComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="auth">
      <section class="story" aria-label="About SecureBank">
        <div class="glow g1"></div><div class="glow g2"></div><div class="gridlines"></div>
        <app-logo [size]="34" />
        <div class="headline">
          <span class="eyebrow accent-text">Scam Shield inside every transfer</span>
          <h1>Security you can feel.<br><span class="grad">Banking you can trust.</span></h1>
          <p>SecureBank checks every payment for scam warning signs <em>before</em> the money leaves your account, and explains what it found in plain language.</p>
        </div>

        <div class="illustration" aria-hidden="true">
          <div class="mock card-a">
            <div class="mock-head"><mat-icon class="filled warn">warning</mat-icon><b>Please check this payment</b><span class="pill">Illustration</span></div>
            <div class="mock-rule"><mat-icon>person_add</mat-icon><span>This is your first payment to this person.</span><em>+25</em></div>
            <div class="mock-rule"><mat-icon>trending_up</mat-icon><span>This is 6x more than you usually send.</span><em>+25</em></div>
            <div class="mock-meter"><span style="width:50%"></span></div>
          </div>
          <div class="mock card-b">
            <mat-icon class="filled shield">shield_lock</mat-icon>
            <div><b>Paused for 30 minutes</b><span>Scammers create urgency. You can cancel any time.</span></div>
          </div>
        </div>

        <ul class="points">
          <li><mat-icon>bolt</mat-icon><span><b>No friction</b> for everyday payments</span></li>
          <li><mat-icon>timer</mat-icon><span><b>Cooling-off holds</b> break scam urgency</span></li>
          <li><mat-icon>emergency_home</mat-icon><span><b>Panic Freeze</b> locks everything in one tap</span></li>
        </ul>
      </section>

      <section class="form-side">
        <div class="form-wrap rise">
          <router-outlet />
        </div>
        <p class="legal"><mat-icon>lock</mat-icon> 256-bit encrypted session · Cyber fraud helpline 1930</p>
      </section>
    </div>
  `,
  styles: [`
    .auth { display: grid; grid-template-columns: minmax(0, 1.05fr) minmax(0, 1fr); min-height: 100vh; }
    .story { position: relative; overflow: hidden; display: flex; flex-direction: column; gap: 36px; padding: 44px 56px; isolation: isolate;
      background: linear-gradient(160deg, #0b1324 0%, #080B12 70%); border-right: 1px solid var(--border); }
    .glow { position: absolute; border-radius: 50%; filter: blur(70px); z-index: -1; }
    .g1 { width: 420px; height: 420px; background: rgba(34,211,238,.18); top: -120px; right: -100px; }
    .g2 { width: 360px; height: 360px; background: rgba(59,130,246,.16); bottom: -140px; left: -80px; }
    .gridlines { position: absolute; inset: 0; z-index: -1; opacity: .35;
      background-image: linear-gradient(rgba(255,255,255,.04) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.04) 1px, transparent 1px);
      background-size: 44px 44px; mask-image: radial-gradient(ellipse at 60% 40%, #000 30%, transparent 75%); }
    .headline { display: flex; flex-direction: column; gap: 16px; max-width: 540px; }
    .accent-text { color: var(--accent); }
    h1 { font-size: clamp(2rem, 1.2rem + 2.2vw, 3rem); line-height: 1.08; letter-spacing: -.035em; }
    .grad { background: linear-gradient(135deg, #22D3EE, #60A5FA); -webkit-background-clip: text; background-clip: text; color: transparent; }
    .headline p { color: var(--text-2); font-size: 1.02rem; max-width: 480px; }
    .illustration { position: relative; height: 250px; max-width: 520px; }
    .mock { position: absolute; border-radius: 20px; background: rgba(18,26,42,.78); border: 1px solid var(--border-strong); backdrop-filter: blur(12px); box-shadow: var(--shadow-3); }
    .card-a { left: 0; top: 0; width: 88%; padding: 18px; display: flex; flex-direction: column; gap: 10px; animation: float 7s ease-in-out infinite; }
    .card-b { right: 0; bottom: 0; width: 66%; padding: 14px 16px; display: flex; gap: 12px; align-items: center; animation: float 7s ease-in-out -3.5s infinite; }
    .mock-head { display: flex; align-items: center; gap: 8px; font-size: .9rem; }
    .mock-head .pill { margin-left: auto; font-size: .65rem; text-transform: uppercase; letter-spacing: .1em; color: var(--faint); border: 1px solid var(--border); border-radius: 99px; padding: 2px 8px; }
    .warn { color: var(--warning); }
    .mock-rule { display: flex; align-items: center; gap: 10px; padding: 9px 12px; border-radius: 12px; background: rgba(8,11,18,.6); font-size: .82rem; color: var(--text-2); }
    .mock-rule .mat-icon { color: var(--warning); width: 18px; height: 18px; font-size: 18px; }
    .mock-rule em { margin-left: auto; font-style: normal; color: var(--warning); font-weight: 700; }
    .mock-meter { height: 6px; border-radius: 3px; background: rgba(255,255,255,.06); overflow: hidden; }
    .mock-meter span { display: block; height: 100%; background: linear-gradient(90deg, var(--success), var(--warning)); }
    .card-b .shield { color: var(--accent); font-size: 30px; width: 30px; height: 30px; }
    .card-b div { display: flex; flex-direction: column; font-size: .82rem; }
    .card-b span { color: var(--muted); font-size: .76rem; }
    .points { list-style: none; margin: auto 0 0; padding: 0; display: flex; gap: 22px; flex-wrap: wrap; }
    .points li { display: flex; align-items: center; gap: 8px; font-size: .84rem; color: var(--muted); }
    .points b { color: var(--text-2); font-weight: 600; }
    .points .mat-icon { color: var(--accent); width: 20px; height: 20px; font-size: 20px; }
    .form-side { display: flex; flex-direction: column; align-items: center; justify-content: center; padding: 40px 24px; gap: 24px; }
    .form-wrap { width: 100%; max-width: 420px; }
    .legal { display: flex; align-items: center; gap: 6px; color: var(--faint); font-size: .76rem; }
    .legal .mat-icon { width: 14px; height: 14px; font-size: 14px; }
    @keyframes float { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-8px); } }
    @media (max-width: 1024px) {
      .auth { grid-template-columns: 1fr; }
      .story { padding: 28px 22px 32px; gap: 20px; border-right: 0; border-bottom: 1px solid var(--border); }
      .illustration, .points { display: none; }
      .headline p { font-size: .94rem; }
    }
  `],
})
export class AuthLayoutComponent {}
