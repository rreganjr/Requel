import { FormControl, FormGroup } from '@angular/forms';
import { rebaseForm } from './rebase-form';

describe('rebaseForm (#628)', () => {
  const was = { name: 'Pay', text: 'By card.' };
  const form = (name: string, text: string) => {
    const f = new FormGroup({ name: new FormControl(name), text: new FormControl(text) });
    f.markAsDirty();
    return f;
  };

  it('takes a field the user left alone, and keeps the one that was typed', () => {
    const f = form('Pay', 'By phone.');
    expect(rebaseForm(f, was, { name: 'Pay the fare', text: 'By card.' })).toBe(false);
    expect(f.value).toEqual({ name: 'Pay the fare', text: 'By phone.' });
    expect(f.dirty).toBe(true);
  });

  it('says when both changed the same field, and keeps what was typed', () => {
    const f = form('Pay', 'By phone.');
    expect(rebaseForm(f, was, { name: 'Pay', text: 'In cash.' })).toBe(true);
    expect(f.value.text).toBe('By phone.');
  });

  it('has nothing left to save when someone else made the same change', () => {
    const f = form('Pay', 'By phone.');
    expect(rebaseForm(f, was, { name: 'Pay', text: 'By phone.' })).toBe(false);
    expect(f.dirty).toBe(false);
  });
});
