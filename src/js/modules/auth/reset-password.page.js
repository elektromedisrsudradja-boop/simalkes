import { el } from '../../utils/dom.js';
import { updatePassword } from '../../core/auth.js';
import { validate, required, minLength } from '../../core/validators.js';
import { createField } from '../../components/field.js';
import { showToast } from '../../components/toast.js';
import { getInstitutionLogoUrl } from '../../services/branding.service.js';

export function renderResetPassword({ navigate }) {
  const errorBox = el('div', { class: 'alert alert-danger', role: 'alert', hidden: true });

  const passwordInput = el('input', {
    type: 'password',
    name: 'new-password',
    autocomplete: 'new-password',
    placeholder: 'Minimal 8 karakter',
  });
  const confirmInput = el('input', {
    type: 'password',
    name: 'confirm-password',
    autocomplete: 'new-password',
    placeholder: 'Ulangi password baru',
  });

  const passwordField = createField({
    label: 'Password baru',
    name: 'new-password',
    control: passwordInput,
    hint: 'Minimal 8 karakter.',
    required: true,
  });
  const confirmField = createField({
    label: 'Ulangi password baru',
    name: 'confirm-password',
    control: confirmInput,
    required: true,
  });

  const submitButton = el('button', { type: 'submit', class: 'btn btn-primary btn-block' }, 'Simpan password');

  const form = el(
    'form',
    { class: 'auth-form', novalidate: true },
    passwordField.wrapper,
    confirmField.wrapper,
    errorBox,
    submitButton
  );

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    errorBox.hidden = true;

    const errors = validate({
      password: [required(passwordInput.value, 'Password baru'), minLength(passwordInput.value, 8, 'Password baru')],
      confirm: [
        required(confirmInput.value, 'Konfirmasi password'),
        confirmInput.value === passwordInput.value ? '' : 'Password tidak sama.',
      ],
    });
    passwordField.setError(errors.password || '');
    confirmField.setError(errors.confirm || '');
    if (errors.password || errors.confirm) return;

    submitButton.disabled = true;
    submitButton.textContent = 'Menyimpan...';
    try {
      await updatePassword(passwordInput.value);
      showToast('Password berhasil diperbarui.', { type: 'success' });
      navigate('/dashboard', { replace: true });
    } catch (error) {
      errorBox.textContent = error.message;
      errorBox.hidden = false;
    } finally {
      submitButton.disabled = false;
      submitButton.textContent = 'Simpan password';
    }
  });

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
          el('h1', { class: 'auth-title' }, 'Atur Ulang Password'),
          el('p', { class: 'auth-subtitle' }, 'Masukkan password baru untuk akun Anda.')
        )
      ),
      el('div', { class: 'auth-panel' }, form)
    )
  );
}
