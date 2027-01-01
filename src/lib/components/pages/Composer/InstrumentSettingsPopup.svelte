<script module lang="ts">
  import type { Component } from 'svelte';
  import type { InstrumentNoteIcon } from '$core/Songs/SongClasses';
  import type { MissingKeyPolicy } from '$core/Songs/layerMerge';
  import IconNoteCircle from '~icons/fa6-solid/circle';
  import IconNoteBorder from '~icons/bi/square';
  import IconNoteLine from '~icons/fa6-solid/minus';
  import { DEFAULT_TRACK_COLOR, TRACK_COLOR_COUNT, drawnTrackColor } from '$core/Songs/trackColor';

  function getReverbValue(reverb: boolean | null): 'Unset' | 'On' | 'Off' {
    if (reverb === null) return 'Unset';
    return reverb ? 'On' : 'Off';
  }

  function toReverbValue(value: string): boolean | null {
    if (value === 'Unset') return null;
    return value === 'On';
  }

  // Each layer icon as InstrumentControls.svelte draws it on the layer's button, at its sizes
  // there (8, 12 and 8 px): their ink, not their boxes, made alike.
  const noteIcons: { kind: InstrumentNoteIcon; icon: Component; iconStyle: string }[] = [
    { kind: 'circle', icon: IconNoteCircle, iconStyle: 'width:0.5rem;height:0.5rem' },
    { kind: 'border', icon: IconNoteBorder, iconStyle: 'width:0.75rem;height:0.75rem' },
    { kind: 'line', icon: IconNoteLine, iconStyle: 'width:0.5rem;height:0.5rem' },
  ];

  /** The Track Colours the dropdown offers, in number order (ADR-0031). */
  const trackColors = Array.from({ length: TRACK_COLOR_COUNT }, (_, i) => i + 1);

  /** A Track Colour as CSS: the theme's, or colour 1 for a theme copy saved before the palette. */
  const trackColorVar = (color: number) =>
    `var(--track-color-${color}, var(--composer-secondary-layer))`;

  type SectionId = 'sound' | 'mix' | 'display' | 'arrange';

  /**
   * WHICH SECTIONS ARE OPEN, kept for the whole visit and not per popup: the panel is opened and
   * closed constantly while composing, and collapsing a section you never touch is only worth the
   * tap if it stays collapsed. Seeded once, on the first open - everything on desktop, only Sound
   * under the composer's mobile breakpoint, where four open sections are taller than a landscape
   * phone and the body would scroll before showing what most opens are for.
   */
  const openSections = $state<Record<SectionId, boolean>>({
    sound: true,
    mix: true,
    display: true,
    arrange: true,
  });
  let sectionsSeeded = false;

  /**
   * WHICH LAYERS A VOLUME EDIT REACHES, kept for the whole visit like the sections: balancing a
   * section of the orchestra is a run of edits on one group, not a choice made per edit.
   */
  let volumeScope = $state<'layer' | 'instrument' | 'group'>('layer');
  /**
   * WHICH LAYERS AN INSTRUMENT SWAP REACHES, remembered between openings like the volume scope:
   * this layer, every layer playing the same instrument, or this layer's group (it and the scale
   * layers made for its missing keys).
   */
  let swapScope = $state<'layer' | 'instrument' | 'group'>('layer');
  /** What a merge-with-fitting does with a note whose pitch class the destination lacks. */
  let fitPolicy = $state<MissingKeyPolicy>('keep');
  const VOLUME_PRESETS = [0, 25, 50, 75, 100];
  const VOLUME_MAX = 125;

  function seedSections() {
    if (sectionsSeeded) return;
    sectionsSeeded = true;
    if (globalThis.matchMedia?.('only screen and (max-width: 1000px)').matches) {
      openSections.mix = false;
      openSections.display = false;
      openSections.arrange = false;
    }
  }
</script>

<script lang="ts">
  import type { Pitch } from '$lib/games/types';
  import { slide, type TransitionConfig } from 'svelte/transition';
  import { cubicIn } from 'svelte/easing';
  import { InstrumentData } from '$core/Songs/SongClasses';
  import { t, tInstrument } from '$i18n/binding.svelte';
  import InstrumentSpecificSettings from '$cmp/inputs/InstrumentSpecificSettings.svelte';
  import { clickOutside } from '$lib/utils/clickOutside';
  import AppButton from '$cmp/inputs/AppButton.svelte';
  import PitchSelect from '$cmp/inputs/PitchSelect.svelte';
  import type { InstrumentName } from '$core/types';
  import InstrumentSelect from '$cmp/inputs/InstrumentSelect.svelte';
  import Switch from '$cmp/inputs/Switch.svelte';
  import { layerGroups, autoLayerName, layersInScope, layerLabels } from '$core/Songs/layerNames';
  import type { ComposedMergeOption } from '$core/Songs/composedLayerMerge';
  import AppSelect from '$cmp/inputs/AppSelect.svelte';
  import { missingKeyOptions } from './missingKeyOptions';
  import HelpTooltip from '$cmp/utility/HelpTooltip.svelte';
  import DecoratedCard from '$cmp/layout/DecoratedCard.svelte';
  import IconPen from '~icons/fa6-solid/pen';
  import IconChevronDown from '~icons/fa6-solid/chevron-down';
  import IconVolumeHigh from '~icons/fa6-solid/volume-high';
  import IconVolumeXmark from '~icons/fa6-solid/volume-xmark';
  import IconCrosshairs from '~icons/fa6-solid/crosshairs';
  import IconArrowUp from '~icons/fa6-solid/arrow-up';
  import IconArrowDown from '~icons/fa6-solid/arrow-down';
  import IconArrowsUpDown from '~icons/fa6-solid/arrows-up-down';
  import IconTrash from '~icons/fa6-solid/trash';
  import IconMinus from '~icons/fa6-solid/minus';
  import IconPlus from '~icons/fa6-solid/plus';
  import IconCompress from '~icons/fa6-solid/compress';
  import { closesOnBack } from '$cmp/shell/closesOnBack.svelte';

  let {
    instrument,
    onChange,
    onChangeMany,
    onDelete,
    onClose,
    onChangePosition,
    onMerge,
    mergeOptions,
    onMergeFit,
    strandedCount = 0,
    onRemoveStranded,
    onEditGroupStart,
    onEditGroupEnd,
    currentLayer,
    instruments,
    songPitch,
    songReverb,
    disabled = false,
  }: {
    currentLayer: number;
    instruments: InstrumentData[];
    instrument: InstrumentData;
    /** The song's own Basepoint, named on the option that follows it. */
    songPitch: Pitch;
    /** The song's own reverb, named on the option that follows it. */
    songReverb: boolean;
    onChange: (instrument: InstrumentData) => void;
    /**
     * One edit over several layers (a volume applied to every layer of an instrument or group),
     * landing as ONE Undo Step. `change` describes each layer's new entry from its current one.
     */
    onChangeMany?: (indices: number[], change: (layer: InstrumentData) => InstrumentData) => void;
    onChangePosition: (direction: 1 | -1) => void;
    /**
     * Fold this layer into the layer at `into`, every note on its key (ComposedSong.mergeTrackInto
     * with no remap). Any layer, not only a neighbour: the destination is the one picked for Fit.
     */
    onMerge: (into: number) => void;
    /**
     * Where this layer could be FOLDED with its notes moved onto keys the destination can play
     * (composedLayerMerge.ts), its own group first, and the suggested destination. Called when the
     * Arrange section is open, so a closed panel never walks the song.
     */
    mergeOptions?: (policy: MissingKeyPolicy) => {
      options: ComposedMergeOption[];
      suggested: ComposedMergeOption | undefined;
    };
    onMergeFit?: (option: ComposedMergeOption) => void;
    /** How many notes of this layer it cannot sound, and the action deleting them. */
    strandedCount?: number;
    onRemoveStranded?: () => void;
    onDelete: () => void;
    onClose: () => void;
    /**
     * Brackets around ONE CONTINUOUS GESTURE - a slider drag, a name being typed - for the
     * composer to collapse into a single Undo Step. See the group bookkeeping below.
     */
    onEditGroupStart?: () => void;
    onEditGroupEnd?: () => void;
    disabled?: boolean;
  } = $props();

  const uid = $props.id();

  // Back closes the panel, which is drawn only while it is open, as "Done" does.
  const surface = closesOnBack(
    'composer.layer-settings',
    () => true,
    () => onClose()
  );

  function closeByPressBeside() {
    surface.closing('backdrop');
    onClose();
  }

  seedSections();

  /**
   * Read when a section toggles, not at mount: svelte/motion's `prefersReducedMotion` builds its
   * MediaQuery on import, which throws wherever `matchMedia` is missing (the test DOM).
   */
  const sectionSlide = () => ({
    duration: globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 0 : 150,
  });

  /**
   * THE WAY OUT IS THE WAY IN, BACKWARDS: the root's `fadeIn` (Utility.scss) played in reverse,
   * the same fade and the same 0.95 scale, but quicker than its 200ms (user call 2026-12-05): a
   * panel being dismissed should get out of the way. An outro's `t` runs `1 - easing(progress)`,
   * so the ease-IN curve is what mirrors the opening's ease-out. A leaving panel takes no presses:
   * a second tap on Done, or on a control under the cursor, would land on a layer already let go.
   */
  const fadeOut: (node: Element) => TransitionConfig = () => ({
    duration: globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 0 : 120,
    easing: cubicIn,
    css: (t) => `opacity: ${t}; transform: scale(${0.95 + 0.05 * t}); pointer-events: none;`,
  });

  /**
   * ONE GESTURE, ONE UNDO STEP (design §5). The mix sliders and the alias field emit an
   * `onChange` PER TICK and each one is a whole `setInstrument` - one Step each. Ungrouped, a
   * single drag from 0 to 125 lands ~125 Steps: half the history's cap, so two drags evict the
   * session's real edits from the bottom, the Savepoint is stranded, and undoing one drag costs 125
   * presses.
   *
   * The brackets are INDEPENDENT and idempotent rather than one shared flag, because they
   * overlap: a pointerdown on the slider is dispatched before the alias field's blur, so a single
   * flag would be closed by that blur and leave the rest of the drag ungrouped. The composer's
   * groups are reentrant, which is exactly what that nesting needs.
   *
   * CLOSED FROM EVERY END A GESTURE CAN HAVE - pointerup, pointercancel, lost capture, blur - plus
   * the popup being taken away mid-drag (delete/merge close it): a group nobody closes never lands
   * its Step and silently swallows every edit made after it.
   */
  let volumeGrouped = false;
  let panGrouped = false;
  let aliasGrouped = false;

  function startVolumeGroup() {
    if (volumeGrouped) return;
    volumeGrouped = true;
    onEditGroupStart?.();
  }

  function endVolumeGroup() {
    if (!volumeGrouped) return;
    volumeGrouped = false;
    onEditGroupEnd?.();
  }

  function startPanGroup() {
    if (panGrouped) return;
    panGrouped = true;
    onEditGroupStart?.();
  }

  function endPanGroup() {
    if (!panGrouped) return;
    panGrouped = false;
    onEditGroupEnd?.();
  }

  function startAliasGroup() {
    if (aliasGrouped) return;
    aliasGrouped = true;
    onEditGroupStart?.();
  }

  function endAliasGroup() {
    if (!aliasGrouped) return;
    aliasGrouped = false;
    onEditGroupEnd?.();
  }

  $effect(() => () => {
    endVolumeGroup();
    endPanGroup();
    endAliasGroup();
  });

  /**
   * EVERY EDIT BELOW GOES THROUGH HERE, and the clone is the point: `instrument` is the LIVE
   * roster entry (InstrumentControls passes `instruments[selected]`), and `InstrumentData.set`
   * assigns onto the object it is called on. Editing it in place hands the song an object that is
   * already the new value, so `ComposedSong.setInstrument`'s `previous` — read out of the roster —
   * IS the edited object, and its "did the name or the Basepoint move?" comparison answers NO for
   * an edit that moved both.
   *
   * That is harmless for a colour or a volume, and it was silently fatal for the two halves of the
   * instrument's IDENTITY once ADR-0007 made them note edits: an instrument swap never ran its
   * button-preserving rewrite and a per-layer Basepoint override never moved its track's notes, so
   * Lyre → Vintage-Lyre stopped re-flavoring and the Undo Step for the edit held the roster change
   * without the notes it should have moved. The vsrg panel states the same fact the other way
   * round, by handing `VsrgSong.setTrack` the previous identity explicitly.
   *
   * A fresh object per edit, therefore: the popup DESCRIBES the entry it wants, and the song is
   * left able to see what moved.
   */
  const edited = (changes: Partial<InstrumentData>) => instrument.clone().set(changes);

  const groups = $derived(layerGroups(instruments, songPitch));
  const autoName = $derived(
    groups[currentLayer]
      ? autoLayerName(groups[currentLayer], songPitch, (name) => tInstrument(name))
      : ''
  );
  /** The layers a volume edit reaches with the current scope (always includes this one). */
  const volumeTargets = $derived(layersInScope(instruments, currentLayer, volumeScope, songPitch));
  const groupLabel = $derived(
    groups[currentLayer]
      ? autoLayerName({ ...groups[currentLayer], pitch: songPitch }, songPitch, (name) =>
          tInstrument(name)
        )
      : ''
  );

  /** This layer and the scale layers made to cover its missing keys ("Violin 2", "Violin 2 (Eb)"). */
  const groupTargets = $derived(layersInScope(instruments, currentLayer, 'group', songPitch));

  /** Every layer playing this layer's instrument, this one included. */
  const instrumentTargets = $derived(
    layersInScope(instruments, currentLayer, 'instrument', songPitch)
  );
  /** The layers a swap reaches with the current scope (always includes this one). */
  const swapTargets = $derived(
    swapScope === 'instrument'
      ? instrumentTargets
      : swapScope === 'group'
        ? groupTargets
        : [currentLayer]
  );
  /** The scope choices worth offering: a scope that reaches only this layer is left out. */
  const swapOptions = $derived([
    { value: 'layer' as const, label: t('instrument_settings:swap_scope_layer') },
    ...(groupTargets.length > 1
      ? [
          {
            value: 'group' as const,
            label: t('instrument_settings:swap_scope_group', { n: groupTargets.length }),
          },
        ]
      : []),
    ...(instrumentTargets.length > 1
      ? [
          {
            value: 'instrument' as const,
            label: t('instrument_settings:swap_scope_instrument', {
              name: tInstrument(instrument.name),
              n: instrumentTargets.length,
            }),
          },
        ]
      : []),
  ]);
  /** The scope in force: one this layer no longer offers falls back to this layer alone. */
  const shownSwapScope = $derived(
    swapOptions.some((option) => option.value === swapScope) ? swapScope : 'layer'
  );

  function changeInstrument(name: InstrumentName) {
    if (shownSwapScope === 'layer' || swapTargets.length <= 1 || !onChangeMany) {
      return onChange(instrument.withInstrument(name));
    }
    onChangeMany(swapTargets, (layer) => layer.withInstrument(name));
  }

  const labels = $derived(layerLabels(instruments, songPitch, (name) => tInstrument(name)));
  /** The user's pick of destination; null = the suggestion. Reset when another layer is shown. */
  let fitChoice = $state<number | null>(null);
  $effect(() => {
    void currentLayer;
    fitChoice = null;
  });
  const fit = $derived.by(() => {
    //read so a roster change or another layer recomputes the preview
    void instruments;
    void currentLayer;
    if (!openSections.arrange || !mergeOptions || instruments.length < 2) return null;
    return mergeOptions(fitPolicy);
  });
  const fitSelected = $derived(
    fit?.options.find((option) => option.into === fitChoice) ?? fit?.suggested
  );

  const clampVolume = (value: number) => Math.max(0, Math.min(VOLUME_MAX, Math.round(value)));

  /**
   * Set or nudge the volume of every layer in scope. `absolute` sets them all to one value; a
   * relative nudge moves each layer from its OWN volume, so a balanced section stays balanced.
   */
  function changeVolume(value: number, relative = false) {
    const next = (layer: InstrumentData) => clampVolume(relative ? layer.volume + value : value);
    if (volumeTargets.length <= 1 || !onChangeMany) {
      return onChange(edited({ volume: next(instrument) }));
    }
    onChangeMany(volumeTargets, (layer) => layer.clone().set({ volume: next(layer) }));
  }
  const panPercent = $derived(Math.round((instrument?.pan ?? 0) * 100));
  const panText = $derived(
    panPercent === 0
      ? t('instrument_settings:pan_center')
      : t(panPercent < 0 ? 'instrument_settings:pan_left' : 'instrument_settings:pan_right', {
          amount: Math.abs(panPercent),
        })
  );
  // The colour shown as picked is the DRAWN one: a stored 9 is drawn as 3 in this version's six,
  // so 3 is what the person sees on the canvas and what the dropdown has to agree with.
  const chosenColor = $derived(drawnTrackColor(instrument?.color ?? DEFAULT_TRACK_COLOR));
  // Each option shows this track's own Note icon in that colour, so the mark reads as the canvas
  // will draw it. The select and its list stand on the primary, the canvas's own colour, which is
  // what the palette is worked out to read on. Named by number: a hue name would be wrong in
  // every other theme.
  const colorOptions = $derived.by(() => {
    const mark = noteIcons.find(({ kind }) => kind === instrument?.icon) ?? noteIcons[0];
    return trackColors.map((color) => ({
      value: color,
      label: t('instrument_settings:note_color_option', { number: color }),
      icon: mark.icon,
      iconStyle: `${mark.iconStyle};color:${trackColorVar(color)}`,
    }));
  });
</script>

{#snippet sectionHeader(id: SectionId, label: string)}
  <button
    type="button"
    class="settings-section-header"
    aria-expanded={openSections[id]}
    onclick={() => (openSections[id] = !openSections[id])}
  >
    {label}
    <IconChevronDown aria-hidden="true" />
  </button>
{/snippet}

<!-- THE ROOT IS OUTSIDE THE {#if} below so its outro is LOCAL to the block that removes the panel,
     the composer's own `{#if isEditing}`: nested in this file's {#if} it would only play as a global
     transition, which also holds the panel on screen while the whole page navigates away. -->
<div
  class="floating-instrument-settings"
  use:clickOutside={{ active: !!instrument, ignoreFocusable: true, onOutside: closeByPressBeside }}
  out:fadeOut
>
  {#if !instrument}
    <DecoratedCard
      class="settings-card settings-card-empty box-shadow"
      size="1.2rem"
      offset="0.1rem"
    >
      {t('instrument_settings:no_instrument_selected')}
    </DecoratedCard>
  {:else}
    <!-- the corner stars the composer's tools card wears, which is why this is a card INSIDE the
         root and not the root itself: the root has to be an element to carry clickOutside -->
    <DecoratedCard class="settings-card box-shadow" size="1.2rem" offset="0.1rem">
      <div class="settings-header">
        <!-- a <label>, so a press on the pen lands in the field it decorates -->
        <label class="settings-name">
          <input
            type="text"
            maxlength="50"
            aria-label={t('instrument_settings:layer_name')}
            value={instrument.autoName ? autoName : instrument.alias}
            {disabled}
            onfocus={startAliasGroup}
            onblur={endAliasGroup}
            oninput={(e) => onChange(edited({ alias: e.currentTarget.value, autoName: false }))}
            placeholder={autoName}
          />
          <IconPen aria-hidden="true" />
        </label>
      </div>

      <div class="settings-body">
        <section>
          {@render sectionHeader('sound', t('instrument_settings:section_sound'))}
          {#if openSections.sound}
            <div class="settings-section-content" transition:slide={sectionSlide()}>
              <!-- WHICH LAYERS AN INSTRUMENT SWAP REACHES, first in the section so the scope is
                   picked before the instrument; a choice that reaches only this layer is left out -->
              {#if swapOptions.length > 1}
                <div
                  class="settings-swap-scope"
                  role="group"
                  aria-label={t('instrument_settings:swap_applies_to')}
                >
                  <span>{t('instrument_settings:swap_applies_to')}</span>
                  <div class="settings-segments" style="--segments:{swapOptions.length}">
                    {#each swapOptions as option (option.value)}
                      <AppButton
                        class="settings-segment"
                        toggled={shownSwapScope === option.value}
                        {disabled}
                        onclick={() => (swapScope = option.value)}
                      >
                        {option.label}
                      </AppButton>
                    {/each}
                  </div>
                </div>
              {/if}
              <div class="settings-row">
                <span id="{uid}-instrument">{t('common:instrument')}</span>
                <InstrumentSelect
                  style="width:var(--settings-control-width)"
                  selected={instrument.name}
                  {disabled}
                  labelledby="{uid}-instrument"
                  surface="composer.layer-instrument"
                  onChange={changeInstrument}
                />
              </div>
              <div class="settings-row">
                <span id="{uid}-pitch">{t('common:pitch')}</span>
                <PitchSelect
                  style="width:var(--settings-control-width)"
                  selected={instrument.pitch as Pitch | ''}
                  unsetLabel="{t('instrument_settings:use_song_pitch')} ({songPitch})"
                  {disabled}
                  labelledby="{uid}-pitch"
                  surface="composer.layer-pitch"
                  onChange={(pitch) => onChange(edited({ pitch }))}
                />
              </div>
              <div class="settings-row">
                <span id="{uid}-reverb">{t('common:reverb')}</span>
                <AppSelect
                  style="width:var(--settings-control-width)"
                  value={getReverbValue(instrument.reverbOverride)}
                  options={[
                    {
                      value: 'Unset',
                      label: `${t('instrument_settings:use_song_reverb')} (${songReverb ? t('common:on') : t('common:off')})`,
                    },
                    { value: 'On', label: t('common:on') },
                    { value: 'Off', label: t('common:off') },
                  ]}
                  {disabled}
                  labelledby="{uid}-reverb"
                  surface="composer.layer-reverb"
                  onChange={(value) => onChange(edited({ reverbOverride: toReverbValue(value) }))}
                />
              </div>
              <!-- What only this layer's instrument has (ADR-0018), always after the settings every layer has -->
              <InstrumentSpecificSettings
                instrument={instrument.name}
                settings={instrument.settings}
                selectStyle="width:var(--settings-control-width)"
                {disabled}
                onChange={(settings) => onChange(edited({ settings }))}
              />
            </div>
          {/if}
        </section>

        <section>
          {@render sectionHeader('mix', t('instrument_settings:section_mix'))}
          {#if openSections.mix}
            <div class="settings-section-content" transition:slide={sectionSlide()}>
              <div class="settings-row">
                <div class="row items-center" style="gap:0.4rem">
                  {t('instrument_settings:volume')}
                  <HelpTooltip buttonStyle="width:1.1rem;height:1.1rem" width={10}>
                    {t('instrument_settings:volume_high_warning')}
                  </HelpTooltip>
                </div>
                <span
                  style={instrument.volume > 100
                    ? `color:hsl(0, ${-40 + instrument.volume}%, 61%)`
                    : ''}
                >
                  {instrument.volume}%
                </span>
              </div>
              <div class="settings-volume">
                <AppButton
                  class="settings-mute flex-centered"
                  toggled={instrument.muted}
                  {disabled}
                  onclick={() => {
                    if (instrument.volume === 0 && !instrument.muted) return;
                    onChange(edited({ muted: !instrument.muted }));
                  }}
                >
                  {#if instrument.muted || instrument.volume === 0}
                    <IconVolumeXmark />
                  {:else}
                    <IconVolumeHigh />
                  {/if}
                </AppButton>
                <input
                  type="range"
                  aria-label={t('instrument_settings:volume')}
                  style="flex:1;min-width:0;opacity:{instrument.muted ? '0.6' : '1'}"
                  min={0}
                  max={125}
                  value={instrument.volume}
                  {disabled}
                  onpointerdown={startVolumeGroup}
                  onpointerup={endVolumeGroup}
                  onpointercancel={endVolumeGroup}
                  onlostpointercapture={endVolumeGroup}
                  onkeydown={startVolumeGroup}
                  onkeyup={endVolumeGroup}
                  onblur={endVolumeGroup}
                  oninput={(e) => changeVolume(Number(e.currentTarget.value))}
                />
              </div>
              <div class="settings-volume-steps">
                <AppButton
                  class="settings-volume-step flex-centered"
                  ariaLabel={t('instrument_settings:volume_down')}
                  tooltip={t('instrument_settings:volume_down')}
                  disabled={disabled || instrument.volume <= 0}
                  onclick={() => changeVolume(-1, true)}
                >
                  <IconMinus />
                </AppButton>
                {#each VOLUME_PRESETS as preset (preset)}
                  <AppButton
                    class="settings-volume-preset"
                    toggled={instrument.volume === preset}
                    {disabled}
                    onclick={() => changeVolume(preset)}
                  >
                    {preset}%
                  </AppButton>
                {/each}
                <AppButton
                  class="settings-volume-step flex-centered"
                  ariaLabel={t('instrument_settings:volume_up')}
                  tooltip={t('instrument_settings:volume_up')}
                  disabled={disabled || instrument.volume >= VOLUME_MAX}
                  onclick={() => changeVolume(1, true)}
                >
                  <IconPlus />
                </AppButton>
              </div>
              <div class="settings-row">
                <span id="{uid}-volume-scope">{t('instrument_settings:volume_applies_to')}</span>
                <AppSelect
                  style="width:var(--settings-control-width)"
                  value={volumeScope}
                  options={[
                    { value: 'layer' as const, label: t('instrument_settings:volume_scope_layer') },
                    {
                      value: 'instrument' as const,
                      label: t('instrument_settings:volume_scope_instrument', {
                        name: tInstrument(instrument.name),
                      }),
                    },
                    {
                      value: 'group' as const,
                      label: t('instrument_settings:volume_scope_group', { name: groupLabel }),
                    },
                  ]}
                  {disabled}
                  labelledby="{uid}-volume-scope"
                  surface="composer.layer-volume-scope"
                  onChange={(scope) => (volumeScope = scope)}
                />
              </div>
              {#if volumeTargets.length > 1}
                <div class="settings-volume-note">
                  {t('instrument_settings:volume_scope_count', { n: volumeTargets.length })}
                </div>
              {/if}
              <div class="settings-row">
                <label for="instrument-pan">{t('instrument_settings:pan')}</label>
                <span>{panText}</span>
              </div>
              <div class="settings-pan">
                <AppButton
                  class="settings-pan-center flex-centered"
                  ariaLabel={t('instrument_settings:pan_center')}
                  tooltip={t('instrument_settings:pan_center')}
                  disabled={disabled || instrument.pan === 0}
                  onclick={() => onChange(edited({ pan: 0 }))}
                >
                  <IconCrosshairs />
                </AppButton>
                <input
                  id="instrument-pan"
                  type="range"
                  min={-100}
                  max={100}
                  step={1}
                  value={panPercent}
                  aria-valuetext={panText}
                  {disabled}
                  onpointerdown={startPanGroup}
                  onpointerup={endPanGroup}
                  onpointercancel={endPanGroup}
                  onlostpointercapture={endPanGroup}
                  onkeydown={startPanGroup}
                  onkeyup={endPanGroup}
                  onblur={endPanGroup}
                  oninput={(e) => onChange(edited({ pan: Number(e.currentTarget.value) / 100 }))}
                />
              </div>
            </div>
          {/if}
        </section>

        <section>
          {@render sectionHeader('display', t('instrument_settings:section_display'))}
          {#if openSections.display}
            <div class="settings-section-content" transition:slide={sectionSlide()}>
              <div class="settings-row">
                <div class="row items-center" style="gap:0.4rem">
                  {t('instrument_settings:auto_name')}
                  <HelpTooltip buttonStyle="width:1.1rem;height:1.1rem" width={12}>
                    {t('instrument_settings:auto_name_description')}
                  </HelpTooltip>
                </div>
                <Switch
                  checked={instrument.autoName}
                  onchange={(on) => {
                    if (disabled) return;
                    //turning it off keeps the name it showed, so nothing visibly changes
                    onChange(
                      edited(on ? { autoName: true } : { autoName: false, alias: autoName })
                    );
                  }}
                />
              </div>
              <div class="settings-row">
                <span id="{uid}-icon">{t('instrument_settings:note_icon')}</span>
                <AppSelect
                  style="width:var(--settings-control-width)"
                  value={instrument.icon}
                  options={noteIcons.map(({ kind, icon, iconStyle }) => ({
                    value: kind,
                    label: t(`common:${kind}`),
                    icon,
                    iconStyle,
                  }))}
                  {disabled}
                  labelledby="{uid}-icon"
                  surface="composer.layer-icon"
                  onChange={(icon) => onChange(edited({ icon }))}
                />
              </div>
              <div class="settings-row">
                <span id="{uid}-color">{t('instrument_settings:note_color')}</span>
                <AppSelect
                  style="width:var(--settings-control-width)"
                  value={chosenColor}
                  options={colorOptions}
                  {disabled}
                  labelledby="{uid}-color"
                  surface="composer.layer-color"
                  onChange={(color) => onChange(edited({ color }))}
                />
              </div>
            </div>
          {/if}
        </section>

        <section>
          {@render sectionHeader('arrange', t('instrument_settings:section_arrange'))}
          {#if openSections.arrange}
            <!-- TWO LABELLED ROWS, never one strip of four: merging FOLDS this layer into its
               neighbour and deletes it, moving only reorders, and reading them as one strip is
               what would let a mis-aimed tap destroy a layer. The harmless pair goes first.
               The bounds are also the single-layer guard: with one layer left, `currentLayer` is
               both 0 and `instruments.length - 1`, so both merges are disabled with nothing to
               merge into. -->
            <div class="settings-section-content" transition:slide={sectionSlide()}>
              <div class="settings-row" role="group" aria-label={t('instrument_settings:position')}>
                <span>{t('instrument_settings:position')}</span>
                <div class="settings-pair">
                  <AppButton
                    onclick={() => onChangePosition(-1)}
                    disabled={disabled || currentLayer === 0}
                    class="settings-arrange-button flex-centered"
                  >
                    <IconArrowUp />
                    {t('instrument_settings:position_up')}
                  </AppButton>
                  <AppButton
                    onclick={() => onChangePosition(1)}
                    disabled={disabled || currentLayer === instruments.length - 1}
                    class="settings-arrange-button flex-centered"
                  >
                    <IconArrowDown />
                    {t('instrument_settings:position_down')}
                  </AppButton>
                </div>
              </div>
              {#if fit && fitSelected}
                <!-- JOINING INTO ANOTHER LAYER: one destination, two ways. Move keeps every note on
                     its key (the sound follows the destination's scale and instrument); Fit keeps
                     the sound, each note moved to a key the destination can PLAY (the same note an
                     octave away when it has one), so a layer the importer added only to reach far
                     notes can go without losing them. -->
                <div class="settings-join" role="group" aria-labelledby="{uid}-join">
                  <span class="settings-join-title" id="{uid}-join">
                    {t('instrument_settings:join_title')}
                  </span>
                  <div class="settings-row">
                    <span id="{uid}-join-into">{t('instrument_settings:join_into')}</span>
                    <AppSelect
                      style="width:var(--settings-control-width)"
                      value={fitSelected.into}
                      options={fit.options.map((option) => ({
                        value: option.into,
                        label: `${labels[option.into]}${
                          option.into === fit.suggested?.into
                            ? ` - ${t('instrument_settings:fit_suggested')}`
                            : ''
                        }`,
                      }))}
                      {disabled}
                      labelledby="{uid}-join-into"
                      surface="composer.layer-fit-into"
                      onChange={(into) => (fitChoice = into)}
                    />
                  </div>
                  <div class="settings-join-ways">
                    <div class="settings-join-way">
                      <span class="settings-join-way-title"
                        >{t('instrument_settings:join_move')}</span
                      >
                      <span class="settings-volume-note">
                        {t('instrument_settings:join_move_description')}
                      </span>
                      <AppButton
                        onclick={() => onMerge(fitSelected.into)}
                        {disabled}
                        class="settings-arrange-button flex-centered"
                      >
                        <IconArrowsUpDown />
                        {t('instrument_settings:join_move')}
                      </AppButton>
                    </div>
                    <div class="settings-join-way">
                      <span class="settings-join-way-title"
                        >{t('instrument_settings:join_fit')}</span
                      >
                      <span class="settings-volume-note">
                        {t('instrument_settings:join_fit_description')}
                      </span>
                      <AppButton
                        onclick={() => onMergeFit?.(fitSelected)}
                        {disabled}
                        toggled
                        class="settings-arrange-button flex-centered"
                      >
                        <IconCompress />
                        {t('instrument_settings:join_fit')}
                      </AppButton>
                    </div>
                  </div>
                  <div class="settings-row">
                    <span id="{uid}-fit-missing">{t('instrument_settings:fit_missing')}</span>
                    <AppSelect
                      style="width:var(--settings-control-width)"
                      value={fitPolicy}
                      options={missingKeyOptions()}
                      {disabled}
                      labelledby="{uid}-fit-missing"
                      surface="composer.layer-fit-missing"
                      onChange={(policy) => (fitPolicy = policy)}
                    />
                  </div>
                  <div class="settings-volume-note">
                    {t('instrument_settings:fit_stats', {
                      kept: `${fitSelected.plan.stats.kept}`,
                      octave: `${fitSelected.plan.stats.octave}`,
                      pitch: `${fitSelected.plan.stats.pitch}`,
                      merged: `${fitSelected.plan.stats.merged}`,
                    })}
                  </div>
                </div>
              {/if}
              {#if strandedCount > 0}
                <!-- the notes this layer cannot sound (dimmed, with a sharp/flat hint on the
                     canvas): what a merge that KEPT missing-key notes leaves to review -->
                <div class="settings-row">
                  <span>{t('instrument_settings:stranded_count', { n: `${strandedCount}` })}</span>
                  <AppButton
                    onclick={() => onRemoveStranded?.()}
                    {disabled}
                    class="settings-arrange-button flex-centered"
                  >
                    <IconTrash />
                    {t('instrument_settings:stranded_remove')}
                  </AppButton>
                </div>
              {/if}
            </div>
          {/if}
        </section>
      </div>

      <div class="settings-footer">
        <AppButton
          class="settings-delete row-centered"
          variant="transparent"
          onclick={onDelete}
          {disabled}
        >
          <IconTrash />
          {t('instrument_settings:delete_layer')}
        </AppButton>
        <AppButton class="settings-done" onclick={onClose}>
          {t('common:done')}
        </AppButton>
      </div>
    </DecoratedCard>
  {/if}
</div>

<style>
  /* The root only places the panel; the card inside it is the panel. */
  .floating-instrument-settings {
    --settings-padding-x: 0.7rem;
    /* ONE WIDTH FOR EVERY CONTROL, the Variant row's included, so they line up in a column whatever
       their row is indented by. A label too long for what is left narrows its control rather than
       breaking mid-word. */
    --settings-control-width: 10.5rem;
    position: absolute;
    width: 19.5rem;
    top: 3.4rem;
    margin-left: 6.6rem;
    z-index: 10;
    animation: fadeIn 0.2s;
  }

  /* THE PANEL IS THREE BANDS: a header and a footer that always show, and a body between them that
     scrolls. Its height is fixed and capped by the viewport below `top`, so whatever the open
     sections add, Done and Delete stay on screen and in place. NO `overflow: hidden` for the
     rounded corners to clip with: the section bands only ever run inside the body, never into a
     corner, and clipping would cut off the card's corner stars, which hang half outside it.
     The card is DecoratedCard's own root div, so it is reached through the panel (see below). */
  .floating-instrument-settings :global(.settings-card) {
    display: flex;
    flex-direction: column;
    /* floored and blurred where see-through: ThemeVars' FLOATING SURFACES */
    background-color: var(--floating-menu-background);
    -webkit-backdrop-filter: var(--floating-menu-background-blur);
    backdrop-filter: var(--floating-menu-background-blur);
    color: var(--menu-background-text);
    border-radius: 0.4rem;
    border: solid 2px var(--secondary);
    /* A FIXED HEIGHT, not a floor: opening or collapsing a section never resizes the panel or
       moves the footer, the body scrolls instead. Tall enough for every section open on a desktop
       window; min() keeps it inside a short one. */
    height: min(36rem, calc(100dvh - 4rem));
    /* on the card and not the root, so the blur is rounded with the border rather than square; no
       `forwards`, so it ends on the floating blur above (Utility.scss) */
    animation: delayBackdrop 0.2s;
  }

  .floating-instrument-settings :global(.settings-card-empty) {
    height: auto;
    padding: 0.6rem var(--settings-padding-x);
  }

  .settings-header {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    padding: 0.4rem var(--settings-padding-x);
  }

  .settings-name {
    flex: 1;
    min-width: 0;
    display: flex;
    align-items: center;
    gap: 0.4rem;
    cursor: text;
    border-bottom: 1px dashed color-mix(in srgb, currentColor 40%, transparent);
  }

  .settings-name:focus-within {
    border-bottom: 1px solid var(--accent);
  }

  .settings-name input {
    flex: 1;
    min-width: 0;
    padding: 0.15rem 0;
    background-color: transparent;
    border: none;
    outline: none;
    color: inherit;
    font: inherit;
    font-size: 1.05rem;
    text-overflow: ellipsis;
  }

  .settings-name input:disabled {
    cursor: not-allowed;
  }

  .settings-name :global(svg) {
    flex-shrink: 0;
    font-size: 0.7rem;
    opacity: 0.5;
  }

  .settings-body {
    flex: 1;
    min-height: 0;
    /* `scroll`, not `auto`: the scrollbar's gutter is always reserved, so the rows do not jump
       sideways when an opened section first makes the body overflow */
    overflow-y: scroll;
    overscroll-behavior: contain;
  }

  .settings-body::-webkit-scrollbar-thumb {
    background: var(--secondary);
  }

  .settings-section-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    width: 100%;
    padding: 0.45rem var(--settings-padding-x);
    background-color: var(--menu-background-layer-10);
    color: inherit;
    border: none;
    border-top: 1px solid var(--menu-background-layer-15);
    font-family: inherit;
    font-size: 0.7rem;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    cursor: pointer;
  }

  .settings-section-header:active {
    background-color: var(--menu-background-layer-20);
  }

  /* Pointer-only, for the reason given at App.css's `.app-button:hover`. */
  @media (hover: hover) {
    .settings-section-header:hover {
      background-color: var(--menu-background-layer-15);
    }
  }

  .settings-section-header :global(svg) {
    font-size: 0.65rem;
    opacity: 0.7;
    transition: rotate 0.15s;
  }

  /* closed points at the band's label, open points down into what it opened */
  .settings-section-header[aria-expanded='false'] :global(svg) {
    rotate: -90deg;
  }

  @media (prefers-reduced-motion: reduce) {
    .settings-section-header :global(svg) {
      transition: none;
    }
  }

  .settings-section-content {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    padding: 0.6rem var(--settings-padding-x) 0.7rem;
  }

  .settings-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
  }

  .settings-volume,
  .settings-pan {
    display: flex;
    align-items: center;
    gap: 0.6rem;
  }

  .settings-volume-steps {
    display: flex;
    align-items: center;
    gap: 0.25rem;
  }

  .floating-instrument-settings :global(.settings-volume-step) {
    min-width: unset;
    width: 1.8rem;
    height: 1.8rem;
    padding: 0;
    flex-shrink: 0;
    border-radius: 2rem;
  }

  .floating-instrument-settings :global(.settings-volume-preset) {
    flex: 1;
    min-width: 0;
    padding: 0.3rem 0;
    font-size: 0.75rem;
  }

  .settings-volume-note {
    font-size: 0.8rem;
    opacity: 0.75;
  }

  .settings-pan input {
    flex: 1;
    min-width: 0;
  }

  /* THE BUTTONS BELOW WEAR THEIR CLASS ON A CHILD COMPONENT'S ROOT (AppButton), which Svelte cannot
     see from here and would prune - so they are reached through the panel, which also keeps them
     beating `.app-button`'s own padding and background in App.css whatever the stylesheet order. */
  .floating-instrument-settings :global(.settings-mute),
  .floating-instrument-settings :global(.settings-pan-center) {
    min-width: unset;
    width: 1.8rem;
    height: 1.8rem;
    padding: 0;
    flex-shrink: 0;
    border-radius: 2rem;
  }

  .settings-swap-scope {
    display: flex;
    flex-direction: column;
    gap: 0.3rem;
  }

  .settings-segments {
    display: grid;
    grid-template-columns: repeat(var(--segments), 1fr);
    gap: 0.3rem;
  }

  .floating-instrument-settings :global(.settings-segment) {
    min-width: 0;
    padding: 0.35rem 0.3rem;
    font-size: 0.8rem;
    line-height: 1.1;
    white-space: normal;
  }

  .settings-join {
    display: flex;
    flex-direction: column;
    gap: 0.4rem;
    padding-top: 0.5rem;
    border-top: 1px solid var(--menu-background-layer-15);
  }

  .settings-join-title,
  .settings-join-way-title {
    font-weight: bold;
  }

  .settings-join-ways {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 0.4rem;
  }

  .settings-join-way {
    display: flex;
    flex-direction: column;
    gap: 0.3rem;
    padding: 0.4rem;
    border-radius: 0.4rem;
    border: 1px solid var(--menu-background-layer-15);
  }

  .settings-join-way .settings-volume-note {
    flex: 1;
  }

  .settings-pair {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 0.3rem;
    width: var(--settings-control-width);
  }

  .floating-instrument-settings :global(.settings-arrange-button) {
    min-width: 0;
    gap: 0.3rem;
    padding: 0.35rem 0.3rem;
    font-size: 0.8rem;
  }

  .floating-instrument-settings :global(.settings-arrange-button svg) {
    flex-shrink: 0;
    font-size: 0.7rem;
  }

  .settings-footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
    padding: 0.5rem var(--settings-padding-x);
    border-top: 1px solid var(--menu-background-layer-15);
  }

  /* RED MIXED TOWARDS THE PANEL'S OWN TEXT COLOUR, not var(--red) as it is: that one is the bright
     red the toasts paint as a background, and as text on the light default menu it falls under
     4.5:1. The text colour is dark on a light menu and light on a dark one, so the mix moves the red
     the way contrast needs on either. */
  .floating-instrument-settings :global(.settings-delete) {
    min-width: unset;
    gap: 0.4rem;
    padding: 0.4rem 0.5rem;
    margin-left: -0.5rem;
    color: color-mix(in srgb, var(--red) 70%, var(--menu-background-text));
  }

  .floating-instrument-settings :global(.settings-done) {
    padding: 0.45rem 1.4rem;
  }

  /* THE COMPOSER'S MOBILE BREAKPOINT, the same query App.css states it with - this popup's own half
     of that block. */
  @media only screen and (max-width: 1000px) {
    .floating-instrument-settings {
      --settings-padding-x: 0.6rem;
      --settings-control-width: 10rem;
      width: 18.5rem;
      top: 0.4rem;
      margin-left: 5.8rem;
    }

    .floating-instrument-settings :global(.settings-card) {
      height: calc(100dvh - 0.8rem);
    }

    .floating-instrument-settings :global(.settings-card-empty) {
      height: auto;
    }

    .settings-header {
      padding-top: 0.3rem;
      padding-bottom: 0.3rem;
    }

    .settings-name input {
      font-size: 0.95rem;
    }

    .settings-section-header {
      padding-top: 0.4rem;
      padding-bottom: 0.4rem;
    }

    .settings-section-content {
      gap: 0.4rem;
      padding: 0.5rem var(--settings-padding-x) 0.55rem;
      font-size: 0.9rem;
    }

    .settings-footer {
      padding: 0.4rem var(--settings-padding-x);
    }

    .floating-instrument-settings :global(.settings-done) {
      padding: 0.35rem 1.2rem;
    }
  }
</style>
