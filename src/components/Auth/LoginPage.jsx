import { Layers } from '../../icons.jsx';

// Google "G" logo SVG — official brand asset colours
function GoogleLogo() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" xmlns="http://www.w3.org/2000/svg">
      <path fill="#4285F4" d="M17.64 9.2c0-.637-.057-1.251-.164-1.84H9v3.481h4.844c-.209 1.125-.843 2.078-1.796 2.716v2.259h2.908c1.702-1.567 2.684-3.875 2.684-6.615z"/>
      <path fill="#34A853" d="M9 18c2.43 0 4.467-.806 5.956-2.184l-2.908-2.259c-.806.54-1.837.859-3.048.859-2.344 0-4.328-1.584-5.036-3.711H.957v2.332C2.438 15.983 5.482 18 9 18z"/>
      <path fill="#FBBC05" d="M3.964 10.705A5.41 5.41 0 0 1 3.682 9c0-.593.102-1.17.282-1.705V4.963H.957A8.996 8.996 0 0 0 0 9c0 1.452.348 2.827.957 4.037l3.007-2.332z"/>
      <path fill="#EA4335" d="M9 3.58c1.321 0 2.508.454 3.44 1.345l2.582-2.58C13.463.891 11.426 0 9 0 5.482 0 2.438 2.017.957 4.963L3.964 7.295C4.672 5.169 6.656 3.58 9 3.58z"/>
    </svg>
  );
}

export default function LoginPage() {
  const params = new URLSearchParams(window.location.search);
  const authError = params.get('auth_error');

  return (
    <div className="login-page">
      <div className="login-card">
        <div className="login-logo">
          <Layers size={32} />
          <h1>Render Studio</h1>
        </div>

        <p className="login-subtitle">
          Your creative workspace. Projects stored in Google Drive.
        </p>

        {authError === 'domain' && (
          <div className="login-error">
            Only Ateneo de Manila accounts (@ateneo.edu) can sign in.
          </div>
        )}
        {authError === 'cancelled' && (
          <div className="login-error">
            Sign-in was cancelled. Please try again.
          </div>
        )}
        {authError === 'failed' && (
          <div className="login-error">
            Authentication failed. Please try again.
          </div>
        )}

        <a href="/auth/google" className="btn-google-signin">
          <GoogleLogo />
          Sign in with Google
        </a>

        <p className="login-note">Ateneo de Manila accounts only (@ateneo.edu)</p>
      </div>
    </div>
  );
}
