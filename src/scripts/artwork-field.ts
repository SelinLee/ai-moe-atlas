type Artwork = {
  entry: string; anchor: string; key: string; label: string; sha256: string; post: string;
};

// Only the key is accepted from the URL. A public link must never decide who
// is signing, what is permitted, or which URL or hash goes into an issue.
export function setupArtworkField() {
  const field = document.querySelector<HTMLElement>('#artwork-field')!;
  const choices = JSON.parse(field.dataset.choices!) as Artwork[];
  const entry = document.querySelector<HTMLSelectElement>('#rights-entry')!;
  const select = document.querySelector<HTMLSelectElement>('#rights-artwork')!;
  const status = document.querySelector<HTMLElement>('#rights-status')!;
  const notice = document.querySelector<HTMLElement>('#artwork-missing')!;
  const inspect = field.querySelector<HTMLAnchorElement>('[data-inspect-artwork]')!;
  const hash = field.querySelector<HTMLElement>('[data-file-hash]')!;
  const summary = field.querySelector<HTMLElement>('[data-artwork-summary]')!;
  const label = field.querySelector<HTMLElement>('[data-file-label]')!;
  const uses = document.querySelector<HTMLElement>('#picture-uses')!;
  const decision = document.querySelector<HTMLSelectElement>('#rights-decision')!;
  const evidence = document.querySelector<HTMLTextAreaElement>('#rights-evidence')!;
  const scopes = document.querySelectorAll<HTMLInputElement>('#rights-form input[name=scope]');
  const selected = () => choices.find(file => file.entry === entry.value && file.key === select.value);

  function showImage() {
    const file = selected();
    summary.hidden = uses.hidden = !file;
    label.textContent = file?.label ?? '';
    inspect.removeAttribute('href');
    if (file) inspect.href = file.entry + '#' + file.anchor;
    hash.textContent = file?.sha256 ?? '';
    // Never carry a decision, terms, or selected uses over to another image.
    for (const input of scopes) {
      if (uses.contains(input)) input.disabled = !file;
      input.checked = false;
    }
    decision.value = '';
    evidence.value = '';
    status.textContent = '';
    notice.hidden = true;
  }

  function showChoices(key = '') {
    const matches = choices.filter(item => item.entry === entry.value);
    field.hidden = select.disabled = !matches.length;
    select.length = 1;
    for (const item of matches) select.add(new Option(item.label, item.key));
    select.value = key;
    showImage();
  }

  entry.addEventListener('change', () => showChoices());
  select.addEventListener('change', showImage);
  const key = new URLSearchParams(location.search).get('artwork');
  const file = choices.find(choice => choice.key === key);
  if (file) entry.value = file.entry;
  showChoices(file?.key);
  notice.hidden = !key || !!file;

  return (values: Record<string, string>) => {
    const file = selected();
    if (!file) return true;
    if (values.decision === 'allowed' && !values.scope) {
      status.textContent = uses.dataset.required!;
      uses.querySelector('input')!.focus();
      return false;
    }
    values.entry = file.entry + '#' + file.anchor;
    values.artwork = [file.key, file.post, 'SHA-256 ' + file.sha256].join(' · ');
    return true;
  };
}
