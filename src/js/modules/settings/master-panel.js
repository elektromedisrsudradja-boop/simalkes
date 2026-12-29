import { el } from '../../utils/dom.js';
import { createField } from '../../components/field.js';
import { createDataTable } from '../../components/data-table.js';
import { createSkeleton } from '../../components/skeleton.js';
import { confirmDialog } from '../../components/confirm.js';
import { openModal } from '../../components/modal.js';
import { showToast } from '../../components/toast.js';
import { toFriendlyError } from '../../utils/errors.js';

export function createMasterPanel(config) {
  const {
    title,
    description = '',
    addLabel,
    emptyTitle,
    emptyDescription = '',
    columns,
    fields,
    list,
    create,
    update,
    remove,
    toForm,
    defaults = {},
    deleteLabel = 'Hapus',
    confirmMessage,
  } = config;

  const body = el('div', { class: 'master-body' });
  const addButton = el('button', { type: 'button', class: 'btn btn-primary', onClick: () => openForm(null) }, addLabel);

  const node = el(
    'section',
    { class: 'card' },
    el(
      'div',
      { class: 'card-head' },
      el(
        'div',
        {},
        el('h2', { class: 'card-title' }, title),
        description ? el('p', { class: 'card-desc' }, description) : null
      ),
      addButton
    ),
    body
  );

  async function load() {
    body.replaceChildren(createSkeleton({ lines: 4 }));
    try {
      const rows = await list();
      const table = createDataTable({
        caption: title,
        columns: [
          ...columns,
          {
            label: 'Aksi',
            className: 'col-actions',
            render: (row) =>
              el(
                'div',
                { class: 'row-actions' },
                el(
                  'button',
                  { type: 'button', class: 'btn btn-secondary btn-sm', onClick: () => openForm(row) },
                  'Ubah'
                ),
                el(
                  'button',
                  {
                    type: 'button',
                    class: 'btn btn-secondary btn-sm btn-danger-text',
                    onClick: () => handleDelete(row),
                  },
                  deleteLabel
                )
              ),
          },
        ],
        rows,
        emptyTitle,
        emptyDescription,
      });
      body.replaceChildren(table);
    } catch (error) {
      body.replaceChildren(el('div', { class: 'alert alert-danger' }, toFriendlyError(error)));
    }
  }

  async function handleDelete(row) {
    const ok = await confirmDialog({
      title: `Hapus ${title.toLowerCase()}?`,
      message: confirmMessage
        ? confirmMessage(row)
        : `Data "${row.name}" akan dihapus. Tindakan ini tidak dapat dibatalkan.`,
      confirmLabel: deleteLabel,
      danger: true,
    });
    if (!ok) return;

    try {
      await remove(row.id);
      showToast('Data berhasil dihapus.', { type: 'success' });
      await load();
    } catch (error) {
      showToast(toFriendlyError(error), { type: 'danger' });
    }
  }

  function openForm(row) {
    const initial = row ? toForm(row) : { ...defaults };
    const controls = {};
    const wrappers = {};

    const fieldNodes = fields.map((field) => {
      if (field.type === 'checkbox') {
        const input = el('input', { type: 'checkbox' });
        input.checked = Boolean(initial[field.name]);
        controls[field.name] = input;
        return el('label', { class: 'checkbox-field' }, input, el('span', {}, field.label));
      }

      const input =
        field.type === 'textarea'
          ? el('textarea', { rows: 3 })
          : el('input', { type: field.type || 'text' });
      input.value = initial[field.name] ?? '';
      if (field.placeholder) input.placeholder = field.placeholder;
      controls[field.name] = input;

      const fieldObj = createField({
        label: field.label,
        name: `master-${field.name}`,
        control: input,
        required: Boolean(field.required),
      });
      wrappers[field.name] = fieldObj;
      return fieldObj.wrapper;
    });

    const errorBox = el('div', { class: 'alert alert-danger', role: 'alert', hidden: true });
    const saveButton = el(
      'button',
      { type: 'button', class: 'btn btn-primary' },
      row ? 'Simpan perubahan' : 'Simpan'
    );
    const form = el('form', { class: 'form-stack', novalidate: true }, ...fieldNodes, errorBox);

    const modal = openModal({
      title: row ? `Ubah ${title.toLowerCase()}` : addLabel,
      content: form,
      footer: [
        el('button', { type: 'button', class: 'btn btn-secondary', onClick: () => modal.close() }, 'Batal'),
        saveButton,
      ],
    });

    async function save() {
      errorBox.hidden = true;
      const values = {};
      let hasError = false;

      for (const field of fields) {
        const control = controls[field.name];
        if (field.type === 'checkbox') {
          values[field.name] = control.checked;
          continue;
        }

        const raw = control.value.trim();
        values[field.name] = raw === '' ? null : raw;

        if (wrappers[field.name]) {
          const message = field.required && !raw ? `${field.label} wajib diisi.` : '';
          wrappers[field.name].setError(message);
          if (message) hasError = true;
        }
      }

      if (hasError) return;

      saveButton.disabled = true;
      saveButton.textContent = 'Menyimpan...';
      try {
        if (row) await update(row.id, values);
        else await create(values);
        modal.close();
        showToast(row ? 'Data berhasil diperbarui.' : 'Data berhasil ditambahkan.', { type: 'success' });
        await load();
      } catch (error) {
        errorBox.textContent = toFriendlyError(error);
        errorBox.hidden = false;
      } finally {
        saveButton.disabled = false;
        saveButton.textContent = row ? 'Simpan perubahan' : 'Simpan';
      }
    }

    form.addEventListener('submit', (event) => {
      event.preventDefault();
      save();
    });
    saveButton.addEventListener('click', save);
  }

  return { node, load };
}
