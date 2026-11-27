
import Link from 'next/link';
import { GoogleAuthButton } from '@/components/GoogleAuthButton';

export default function Signup() {
  return (
    <main className="auth-page">
      <div className="auth-decoration auth-decoration-one">✳</div>
      <div className="auth-decoration auth-decoration-two">♡</div>

      <section className="auth-card">
        <div className="section-kicker">
          YOUR STORY STARTS HERE
        </div>

        <h1>
          Let's make a<br />
          <em>good connection.</em>
        </h1>

        <p>
          No passwords to remember. Create your Kindred
          account with your Google account, then make
          your profile your own.
        </p>

        <GoogleAuthButton
          label="Sign up with Google"
        />

        <div className="auth-switch">
          Already part of Kindred?{' '}
          <Link href="/login">Log in</Link>
        </div>

        <small className="auth-legal">
          By continuing, you confirm that you are 18 or older
          and agree to Kindred's Terms and Privacy Policy.
        </small>
      </section>
    </main>
  );
}
