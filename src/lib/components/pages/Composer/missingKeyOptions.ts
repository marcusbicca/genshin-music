// The choices of "what happens to a note the destination has no key for" (layerMerge.ts), as the
// App's own select lists them: shared by the layer panel's "Fit into" and the MIDI importer.
import { t } from '$i18n/binding.svelte';
import type { MissingKeyPolicy } from '$core/Songs/layerMerge';

export function missingKeyOptions(): { value: MissingKeyPolicy; label: string }[] {
  return [
    { value: 'keep', label: t('instrument_settings:fit_missing_keep') },
    { value: 'nearest', label: t('instrument_settings:fit_missing_nearest') },
    { value: 'drop', label: t('instrument_settings:fit_missing_drop') },
  ];
}
