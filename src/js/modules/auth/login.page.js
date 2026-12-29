import { el } from '../../utils/dom.js';
import { signIn, sendPasswordReset } from '../../core/auth.js';
import { validate, required, email as emailRule } from '../../core/validators.js';
import { createField } from '../../components/field.js';
import { getInstitutionLogoUrl } from '../../services/branding.service.js';

export function renderLogin({ navigate }) {
  const loginError = el('div', { class: 'alert alert-danger', role: 'alert', hidden: true });
  const loginInfo = el('div', { class: 'alert alert-success', role: 'status', hidden: true });
  const resetError = el('div', { class: 'alert alert-danger', role: 'alert', hidden: true });
  const resetInfo = el('div', { class: 'alert alert-success', role: 'status', hidden: true });

  const emailInput = el('input', {
    type: 'email',
    name: 'email',
    autocomplete: 'email',
    placeholder: 'nama@institusi.go.id',
  });
  const passwordInput = el('input', {
    type: 'password',
    name: 'password',
    autocomplete: 'current-password',
    placeholder: 'Password',
  });

  const toggleButton = el(
    'button',
    {
      type: 'button',
      class: 'password-toggle',
      'aria-label': 'Tampilkan password',
      onClick: () => {
        const show = passwordInput.type === 'password';
        passwordInput.type = show ? 'text' : 'password';
        toggleButton.textContent = show ? 'Sembunyikan' : 'Tampilkan';
        toggleButton.setAttribute('aria-label', show ? 'Sembunyikan password' : 'Tampilkan password');
      },
    },
    'Tampilkan'
  );

  const emailField = createField({ label: 'Email', name: 'email', control: emailInput, required: true });
  const passwordField = createField({
    label: 'Password',
    name: 'password',
    control: passwordInput,
    required: true,
    aside: toggleButton,
  });

  const submitButton = el('button', { type: 'submit', class: 'btn btn-primary btn-block' }, 'Masuk');

  const loginForm = el(
    'form',
    { class: 'auth-form', novalidate: true },
    emailField.wrapper,
    passwordField.wrapper,
    loginError,
    loginInfo,
    submitButton
  );

  loginForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    loginError.hidden = true;
    loginInfo.hidden = true;

    const errors = validate({
      email: [emailRule(emailInput.value)],
      password: [required(passwordInput.value, 'Password')],
    });
    emailField.setError(errors.email || '');
    passwordField.setError(errors.password || '');
    if (errors.email || errors.password) return;

    submitButton.disabled = true;
    submitButton.textContent = 'Memproses...';
    try {
      await signIn(emailInput.value.trim(), passwordInput.value);
      navigate('/dashboard', { replace: true });
    } catch (error) {
      loginError.textContent = error.message;
      loginError.hidden = false;
    } finally {
      submitButton.disabled = false;
      submitButton.textContent = 'Masuk';
    }
  });

  const forgotLink = el(
    'button',
    { type: 'button', class: 'link-button', onClick: () => showReset(true) },
    'Lupa password?'
  );
  const loginAlt = el('p', { class: 'auth-alt' }, forgotLink);

  const resetEmailInput = el('input', {
    type: 'email',
    name: 'reset-email',
    autocomplete: 'email',
    placeholder: 'nama@institusi.go.id',
  });
  const resetEmailField = createField({
    label: 'Email',
    name: 'reset-email',
    control: resetEmailInput,
    required: true,
  });
  const resetButton = el('button', { type: 'submit', class: 'btn btn-primary btn-block' }, 'Kirim tautan reset');

  const resetForm = el(
    'form',
    { class: 'auth-form', novalidate: true, hidden: true },
    resetEmailField.wrapper,
    resetError,
    resetInfo,
    resetButton
  );

  resetForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    resetError.hidden = true;
    resetInfo.hidden = true;

    const errors = validate({ email: [emailRule(resetEmailInput.value, 'Email')] });
    resetEmailField.setError(errors.email || '');
    if (errors.email) return;

    resetButton.disabled = true;
    resetButton.textContent = 'Mengirim...';
    try {
      await sendPasswordReset(resetEmailInput.value.trim());
      resetInfo.textContent = 'Jika email terdaftar, tautan atur ulang password sudah dikirim. Cek kotak masuk email Anda.';
      resetInfo.hidden = false;
    } catch (error) {
      resetError.textContent = error.message;
      resetError.hidden = false;
    } finally {
      resetButton.disabled = false;
      resetButton.textContent = 'Kirim tautan reset';
    }
  });

  const resetBack = el(
    'button',
    { type: 'button', class: 'link-button', onClick: () => showReset(false) },
    'Kembali ke halaman masuk'
  );
  const resetAlt = el('p', { class: 'auth-alt', hidden: true }, resetBack);

  function showReset(active) {
    loginForm.hidden = active;
    loginAlt.hidden = active;
    resetForm.hidden = !active;
    resetAlt.hidden = !active;
    loginError.hidden = true;
    loginInfo.hidden = true;
    resetError.hidden = true;
    resetInfo.hidden = true;
    if (active) resetEmailInput.focus();
    else emailInput.focus();
  }

  const brandLogo = el('img', { class: 'brand-logo', alt: 'Logo institusi', hidden: true });
  const brandMark = el('span', { class: 'brand-mark', 'aria-hidden': 'true' }, '+');
  getInstitutionLogoUrl().then((url) => {
    if (!url) return;
    brandLogo.src = url;
    brandLogo.hidden = false;
    brandMark.hidden = true;
  });

  return el(
    'div',
    { class: 'auth-page' },
    el(
      'div',
      { class: 'auth-card' },
      el(
        'div',
        { class: 'auth-brand' },
        brandMark,
        brandLogo,
        el(
          'div',
          {},
          el('h1', { class: 'auth-title' }, 'SIM-ALKES'),
          el(
            'p',
            { class: 'auth-subtitle' },
            'Sistem Informasi Inventarisasi, Pemeliharaan, Kalibrasi, dan Mutasi Alat Kesehatan'
          )
        )
      ),
      el('div', { class: 'auth-panel' }, loginForm, loginAlt, resetForm, resetAlt)
    ),
    el('p', { class: 'auth-footnote' }, 'Masuk hanya untuk akun administrator yang terdaftar.')
  );
}
