/**
 * Helfer, die im Browser laufen. Wird per page.addInitScript() injiziert
 * und muss deshalb vollständig in sich geschlossen sein (keine Imports).
 */
export function installA11yHelpers() {
  const w = window as unknown as { __a11y: unknown };
  if (w.__a11y) return;

  const TABBABLE =
    'a[href],area[href],button,input,select,textarea,summary,iframe,[tabindex],[contenteditable=""],[contenteditable="true"],audio[controls],video[controls]';

  let zaehler = 0;
  const idVon = (el: Element) => {
    if (!el.hasAttribute('data-a11y-id')) el.setAttribute('data-a11y-id', String(++zaehler));
    return el.getAttribute('data-a11y-id')!;
  };

  const selektor = (el: Element): string => {
    if (el.id) return `#${CSS.escape(el.id)}`;
    const teile: string[] = [];
    let e: Element | null = el;
    while (e && e.nodeType === 1 && teile.length < 5) {
      if (e.id) {
        teile.unshift(`#${CSS.escape(e.id)}`);
        break;
      }
      let t = e.tagName.toLowerCase();
      const klassen = Array.from(e.classList)
        .filter((c) => !c.startsWith('a11y-'))
        .slice(0, 2)
        .map((c) => `.${CSS.escape(c)}`)
        .join('');
      t += klassen;
      const eltern: Element | null = e.parentElement;
      if (eltern) {
        const gleiche = Array.from(eltern.children).filter((c) => c.tagName === e!.tagName);
        if (gleiche.length > 1) t += `:nth-of-type(${gleiche.indexOf(e) + 1})`;
      }
      teile.unshift(t);
      e = eltern;
    }
    return teile.join(' > ');
  };

  const name = (el: Element): string => {
    const h = el as HTMLElement & { alt?: string; placeholder?: string };
    const n =
      el.getAttribute('aria-label') ||
      (el.getAttribute('aria-labelledby') || '')
        .split(/\s+/)
        .map((id) => document.getElementById(id)?.textContent || '')
        .join(' ') ||
      h.innerText ||
      h.alt ||
      el.getAttribute('title') ||
      h.placeholder ||
      '';
    return n.replace(/\s+/g, ' ').trim().slice(0, 80);
  };

  const sichtbar = (el: Element): boolean => {
    const anyEl = el as Element & { checkVisibility?: (o?: object) => boolean };
    if (anyEl.checkVisibility && !anyEl.checkVisibility({ visibilityProperty: true, opacityProperty: false })) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  };

  const istFixiert = (el: Element | null): boolean => {
    for (let e = el; e && e !== document.documentElement; e = e.parentElement) {
      const p = getComputedStyle(e).position;
      if (p === 'fixed' || p === 'sticky') return true;
    }
    return false;
  };

  const tabbables = (): Element[] => {
    const gesehenRadio = new Set<string>();
    return Array.from(document.querySelectorAll(TABBABLE)).filter((el) => {
      const h = el as HTMLElement & { disabled?: boolean; type?: string; name?: string };
      if (h.tabIndex < 0 || h.disabled) return false;
      if (h.closest('[inert]')) return false;
      if (el.tagName === 'INPUT' && h.type === 'hidden') return false;
      if (!sichtbar(el)) return false;
      if (el.tagName === 'INPUT' && h.type === 'radio' && h.name) {
        if (gesehenRadio.has(h.name)) return false;
        gesehenRadio.add(h.name);
      }
      return true;
    });
  };

  /** Ist das Element vollständig von fixierten/sticky Elementen verdeckt? (2.4.11) */
  const verdeckt = (el: Element): { verdeckt: boolean; durch?: string } => {
    const r = el.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    if (r.bottom <= 0 || r.top >= vh || r.right <= 0 || r.left >= vw) return { verdeckt: false };
    const clamp = (v: number, max: number) => Math.min(Math.max(v, 1), max - 1);
    const punkte = [
      [r.left + 2, r.top + 2],
      [r.right - 2, r.top + 2],
      [r.left + 2, r.bottom - 2],
      [r.right - 2, r.bottom - 2],
      [r.left + r.width / 2, r.top + r.height / 2],
    ].map(([x, y]) => [clamp(x, vw), clamp(y, vh)]);
    let durch: Element | null = null;
    for (const [x, y] of punkte) {
      const oben = document.elementFromPoint(x, y);
      if (!oben || oben === el || el.contains(oben) || oben.contains(el)) return { verdeckt: false };
      if (!istFixiert(oben)) return { verdeckt: false };
      durch = oben;
    }
    return { verdeckt: true, durch: durch ? selektor(durch) : undefined };
  };

  const fokusInfo = () => {
    let el = document.activeElement;
    while (el && el.shadowRoot && el.shadowRoot.activeElement) el = el.shadowRoot.activeElement;
    if (!el || el === document.body || el === document.documentElement) return { body: true as const };
    const r = el.getBoundingClientRect();
    const v = verdeckt(el);
    return {
      body: false as const,
      id: idVon(el),
      selektor: selektor(el),
      name: name(el),
      tag: el.tagName.toLowerCase(),
      fixiert: istFixiert(el),
      x: r.left + window.scrollX,
      y: r.top + window.scrollY,
      breite: r.width,
      hoehe: r.height,
      verdeckt: v.verdeckt,
      verdecktDurch: v.durch,
      skipLink:
        el.tagName === 'A' &&
        (el.getAttribute('href') || '').startsWith('#') &&
        (el.getAttribute('href') || '').length > 1 &&
        !!document.getElementById(decodeURIComponent((el.getAttribute('href') || '').slice(1))),
      inMain: !!el.closest('main,[role="main"]'),
      // Fokus in einem modalen Dialog darf (und soll) dort bleiben
      modal: (() => {
        const m = el.closest('[aria-modal="true"],dialog[open]');
        return m ? selektor(m) : null;
      })(),
      url: location.href,
    };
  };

  /** Element per Tastatur-Fokus-ID wiederfinden */
  const perId = (id: string) => document.querySelector(`[data-a11y-id="${id}"]`);

  /** Klickbar wirkende Elemente, die per Tastatur nicht erreichbar sind (2.1.1) */
  const klickbarOhneTastatur = () => {
    const interaktiv = 'a[href],button,input,select,textarea,summary,label,[tabindex],[contenteditable]';
    const treffer: { selektor: string; name: string }[] = [];
    for (const el of Array.from(document.body.querySelectorAll('*'))) {
      if (treffer.length >= 25) break;
      const h = el as HTMLElement;
      const hatOnclick = h.hasAttribute('onclick');
      const zeiger = getComputedStyle(h).cursor === 'pointer';
      if (!hatOnclick && !zeiger) continue;
      if (h.closest(interaktiv) || h.querySelector(interaktiv)) continue;
      // Nur das äußerste Element einer Zeiger-Gruppe melden
      if (zeiger && !hatOnclick && h.parentElement && getComputedStyle(h.parentElement).cursor === 'pointer') continue;
      if (!sichtbar(h) || !h.innerText?.trim()) continue;
      treffer.push({ selektor: selektor(h), name: name(h) });
    }
    return treffer;
  };

  /** Elemente, deren Textinhalt abgeschnitten wird (für 1.4.12) */
  const abgeschnitten = (): string[] => {
    const liste: string[] = [];
    for (const el of Array.from(document.body.querySelectorAll('*'))) {
      const h = el as HTMLElement;
      if (!h.innerText || !h.innerText.trim()) continue;
      const cs = getComputedStyle(h);
      const versteckt = (o: string) => o === 'hidden' || o === 'clip';
      const y = versteckt(cs.overflowY) && h.scrollHeight > h.clientHeight + 2;
      const x = versteckt(cs.overflowX) && h.scrollWidth > h.clientWidth + 2;
      if ((x || y) && sichtbar(h) && h.clientHeight > 0) {
        // visuell versteckte Hilfstexte (sr-only) ignorieren
        if (h.clientWidth <= 1 || h.clientHeight <= 1) continue;
        liste.push(selektor(h));
      }
    }
    return liste;
  };

  /** Elemente, die bei schmalem Viewport über den rechten Rand ragen (1.4.10) */
  const ueberbreite = () => {
    const cw = document.documentElement.clientWidth;
    const sw = document.documentElement.scrollWidth;
    const scrollt = (e: Element | null) => {
      for (let p = e; p && p !== document.body; p = p.parentElement) {
        const o = getComputedStyle(p).overflowX;
        if (o === 'auto' || o === 'scroll' || o === 'hidden' || o === 'clip') return true;
      }
      return false;
    };
    const ausnahme = 'table,pre,code,svg,canvas,video,iframe,[role="img"],[role="application"]';
    const taeter: { selektor: string; ausnahme: boolean; rechts: number }[] = [];
    for (const el of Array.from(document.body.querySelectorAll('*'))) {
      const r = el.getBoundingClientRect();
      if (r.right <= cw + 1 || r.width === 0) continue;
      if (scrollt(el.parentElement)) continue;
      // nur das oberste überstehende Element melden
      const eltern = el.parentElement;
      if (eltern && eltern !== document.body && eltern.getBoundingClientRect().right > cw + 1) continue;
      taeter.push({ selektor: selektor(el), ausnahme: !!el.closest(ausnahme), rechts: Math.round(r.right) });
      if (taeter.length >= 15) break;
    }
    return { cw, sw, querscroll: sw > cw + 1, taeter };
  };

  /** Blockiert ein Feld das Einfügen? (3.3.8) */
  const einfuegenBlockiert = () => {
    const felder = Array.from(document.querySelectorAll('input[type="password"], input[autocomplete="one-time-code"]'));
    return felder.map((el) => {
      const dt = new DataTransfer();
      dt.setData('text/plain', 'test');
      const ev = new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true });
      const durchgelassen = el.dispatchEvent(ev);
      return { selektor: selektor(el), blockiert: !durchgelassen };
    });
  };

  // ---------- Farben und Kontrast ----------
  type RGBA = [number, number, number, number];
  const farbe = (s: string): RGBA | null => {
    const m = /rgba?\(([^)]+)\)/.exec(s);
    if (!m) return null;
    const t = m[1].split(/[\s,/]+/).filter(Boolean).map(Number);
    return [t[0], t[1], t[2], t.length > 3 ? t[3] : 1];
  };
  const luminanz = ([r, g, b]: RGBA) => {
    const k = (c: number) => {
      const v = c / 255;
      return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * k(r) + 0.7152 * k(g) + 0.0722 * k(b);
  };
  const kontrast = (a: RGBA, b: RGBA) => {
    const [h, d] = [luminanz(a), luminanz(b)].sort((x, y) => y - x);
    return (h + 0.05) / (d + 0.05);
  };
  const mischen = (oben: RGBA, unten: RGBA): RGBA => {
    const a = oben[3];
    return [0, 1, 2].map((i) => oben[i] * a + unten[i] * (1 - a)).concat(1) as RGBA;
  };
  /** Effektive Hintergrundfarbe (Bilder/Verläufe werden ignoriert → null) */
  const hintergrund = (el: Element | null): RGBA | null => {
    const stapel: RGBA[] = [];
    for (let e = el; e; e = e.parentElement) {
      const cs = getComputedStyle(e);
      if (cs.backgroundImage && cs.backgroundImage !== 'none') return null;
      const c = farbe(cs.backgroundColor);
      if (c && c[3] > 0) {
        stapel.push(c);
        if (c[3] >= 1) break;
      }
    }
    let ergebnis: RGBA = [255, 255, 255, 1];
    for (const c of stapel.reverse()) ergebnis = mischen(c, ergebnis);
    return ergebnis;
  };

  /**
   * 1.4.11 Nicht-Text-Kontrast: Ist die Begrenzung eines Bedienelements erkennbar?
   * Erkennbar = Rahmen ODER eigene Fläche mit ≥ 3:1 gegen die Umgebung.
   */
  const nichtTextKontrast = () => {
    const sel =
      'input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=submit]):not([type=button]):not([type=image]),select,textarea';
    const treffer: { selektor: string; name: string; rahmen: number; flaeche: number }[] = [];
    for (const el of Array.from(document.querySelectorAll(sel))) {
      if (!sichtbar(el) || treffer.length >= 25) continue;
      const cs = getComputedStyle(el);
      const umgebung = hintergrund(el.parentElement);
      const eigene = hintergrund(el);
      if (!umgebung || !eigene) continue;
      const seiten = ['Top', 'Right', 'Bottom', 'Left'] as const;
      let rahmen = 1;
      for (const s of seiten) {
        const breite = parseFloat(cs.getPropertyValue(`border-${s.toLowerCase()}-width`));
        const c = farbe(cs.getPropertyValue(`border-${s.toLowerCase()}-color`));
        if (breite >= 1 && c && c[3] > 0 && cs.getPropertyValue(`border-${s.toLowerCase()}-style`) !== 'none') {
          rahmen = Math.max(rahmen, kontrast(mischen(c, umgebung), umgebung));
        }
      }
      const flaeche = kontrast(eigene, umgebung);
      if (rahmen < 3 && flaeche < 3) {
        treffer.push({ selektor: selektor(el), name: name(el), rahmen: +rahmen.toFixed(2), flaeche: +flaeche.toFixed(2) });
      }
    }
    return treffer;
  };

  // ---------- Sichtbarkeit vorher/nachher (1.4.13, 4.1.3) ----------
  let sichtbarVorher = new Set<Element>();
  const sichtbarMerken = () => {
    sichtbarVorher = new Set(Array.from(document.body.querySelectorAll('*')).filter((e) => sichtbar(e)));
    return sichtbarVorher.size;
  };
  /** Neu sichtbar gewordene Elemente mit Text (nur die äußersten) */
  const neuSichtbar = () => {
    const neu = Array.from(document.body.querySelectorAll('*')).filter(
      (e) => !sichtbarVorher.has(e) && sichtbar(e) && ((e as HTMLElement).innerText ?? '').trim(),
    );
    const aeussere = neu.filter((e) => !neu.some((o) => o !== e && o.contains(e)));
    return aeussere.slice(0, 5).map((e) => {
      const r = e.getBoundingClientRect();
      return {
        id: idVon(e),
        selektor: selektor(e),
        text: ((e as HTMLElement).innerText ?? '').trim().slice(0, 80),
        live: !!e.closest('[aria-live],[role=alert],[role=status],[role=log]'),
        x: r.left + r.width / 2,
        y: r.top + r.height / 2,
      };
    });
  };
  const istSichtbar = (id: string) => {
    const el = perId(id);
    return !!el && sichtbar(el);
  };

  /** Hover-Kandidaten für 1.4.13: Elemente, die typischerweise Tooltips/Popover auslösen */
  const hoverZiele = (max: number) => {
    const sel =
      '[aria-describedby],[aria-haspopup],[data-tooltip],[data-tip],[data-bs-toggle="tooltip"],[popovertarget],a[href],button';
    return Array.from(document.querySelectorAll(sel))
      .filter((e) => sichtbar(e) && !e.closest('[aria-modal="true"],dialog[open]'))
      .sort((a, b) => Number(b.matches('[aria-describedby],[aria-haspopup],[data-tooltip],[data-tip],[popovertarget]')) - Number(a.matches('[aria-describedby],[aria-haspopup],[data-tooltip],[data-tip],[popovertarget]')))
      .slice(0, max)
      .map((e) => ({ id: idVon(e), selektor: selektor(e), name: name(e) }));
  };

  // ---------- 2.4.4 Linkzweck ----------
  const NICHTSSAGEND = /^(hier|hier klicken|klicken sie hier|mehr|mehr erfahren|mehr lesen|weiter|weiterlesen|link|details|info|click here|here|more|read more|learn more)[\s.…›»>]*$/i;
  const zugaenglicherName = (el: Element): string => {
    const h = el as HTMLElement;
    const n =
      el.getAttribute('aria-label') ||
      (el.getAttribute('aria-labelledby') || '')
        .split(/\s+/)
        .map((id) => document.getElementById(id)?.textContent || '')
        .join(' ') ||
      h.innerText ||
      Array.from(el.querySelectorAll('img[alt]')).map((i) => i.getAttribute('alt')).join(' ') ||
      el.getAttribute('title') ||
      '';
    return n.replace(/\s+/g, ' ').trim();
  };
  const linkTexte = () => {
    const links = Array.from(document.querySelectorAll('a[href]')).filter((e) => sichtbar(e));
    const nichtssagend = links
      .map((e) => ({ e, n: zugaenglicherName(e) }))
      .filter(({ n }) => NICHTSSAGEND.test(n))
      .map(({ e, n }) => ({ selektor: selektor(e), name: n, href: e.getAttribute('href') || '' }));
    // gleicher Name, verschiedene Ziele
    const proName = new Map<string, Set<string>>();
    const beispiel = new Map<string, Element>();
    for (const e of links) {
      const n = zugaenglicherName(e).toLowerCase();
      if (!n || NICHTSSAGEND.test(n)) continue;
      const ziel = (e as HTMLAnchorElement).href.replace(/#.*$/, '');
      if (!proName.has(n)) proName.set(n, new Set());
      proName.get(n)!.add(ziel);
      if (!beispiel.has(n)) beispiel.set(n, e);
    }
    const mehrdeutig = [...proName]
      .filter(([, ziele]) => ziele.size > 1)
      .map(([n, ziele]) => ({ selektor: selektor(beispiel.get(n)!), name: n, ziele: ziele.size }));
    return { nichtssagend: nichtssagend.slice(0, 15), mehrdeutig: mehrdeutig.slice(0, 10) };
  };
  // ---------- Verlinkte PDF-Dateien ----------
  const pdfLinks = () =>
    Array.from(new Set(
      Array.from(document.querySelectorAll('a[href]'))
        .map((a) => (a as HTMLAnchorElement).href)
        .filter((h) => /^https?:/i.test(h) && /\.pdf(?:$|[?#])/i.test(h)),
    ));

  // ---------- 2.2.2 Bewegung ----------
  const aenderungen = new Map<Element, number[]>();
  let bewegungsBeginn = 0;
  let beobachter: MutationObserver | undefined;
  /** Merkt sich ab jetzt, welche sichtbaren Elemente ein Skript von selbst verändert. */
  const bewegungBeobachten = () => {
    beobachter?.disconnect();
    aenderungen.clear();
    bewegungsBeginn = performance.now();
    beobachter = new MutationObserver((liste) => {
      const t = performance.now() - bewegungsBeginn;
      for (const m of liste) {
        const el = m.target.nodeType === 1 ? (m.target as Element) : m.target.parentElement;
        if (!el || el === document.documentElement || el === document.body) continue;
        if (m.type === 'attributes' && m.oldValue === el.getAttribute(m.attributeName!)) continue;
        if (
          m.type === 'childList' &&
          !Array.from(m.addedNodes).some((n) =>
            n.nodeType === 1 ? !/^(SCRIPT|STYLE|LINK|TEMPLATE)$/.test((n as Element).tagName) : !!n.textContent?.trim(),
          )
        )
          continue;
        const zeiten = aenderungen.get(el) ?? [];
        // Änderungen im selben Takt zählen einmal
        if (!zeiten.length || t - zeiten[zeiten.length - 1] >= 400) zeiten.push(t);
        aenderungen.set(el, zeiten);
      }
    });
    beobachter.observe(document.body, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
      attributeFilter: ['style', 'class', 'src', 'transform', 'd'],
      attributeOldValue: true,
    });
  };
  /** Bilder und Zeichenflächen, deren Bewegung nur ein Bildvergleich zeigt */
  const bewegteBilder = () =>
    Array.from(document.querySelectorAll('canvas,img'))
      .filter((e) => sichtbar(e) && (e.tagName === 'CANVAS' || /\.(gif|apng|webp)(?:$|[?#])|^data:image\/(gif|apng|webp)/i.test((e as HTMLImageElement).currentSrc)))
      .slice(0, 8)
      .map((e) => ({ id: idVon(e), selektor: selektor(e) }));
  /** Was bewegt sich länger als 5 Sekunden? Aufruf nach der Beobachtungszeit. */
  const bewegungErgebnis = async () => {
    beobachter?.disconnect();
    const treffer = new Map<Element, string>();
    const merken = (el: Element | null, wie: string) => {
      if (el && !treffer.has(el) && sichtbar(el)) treffer.set(el, wie);
    };
    for (const a of document.getAnimations()) {
      if (a.playState !== 'running' || !(a.timeline instanceof DocumentTimeline)) continue;
      const ende = Number(a.effect?.getComputedTiming().endTime ?? 0);
      if (ende > 5000) merken((a.effect as KeyframeEffect | null)?.target ?? null, ende === Infinity ? 'endlose CSS- oder Web-Animation' : `Animation über ${Math.round(ende / 1000)} s`);
    }
    for (const v of Array.from(document.querySelectorAll('video'))) {
      // Stumme Videos startet Chrome erst, wenn sie im Bild sind
      if (v.autoplay && v.paused && sichtbar(v)) {
        v.scrollIntoView({ block: 'center' });
        await new Promise((ok) => setTimeout(ok, 500));
      }
      // Kann der Testbrowser das Format nicht abspielen, zählt das autoplay-Attribut
      const nichtLesbar = v.autoplay && (!!v.error || v.networkState === HTMLMediaElement.NETWORK_NO_SOURCE);
      if ((!v.paused && !v.ended && (v.loop || !(v.duration <= 5))) || nichtLesbar) merken(v, 'Video startet von selbst');
    }
    for (const a of Array.from(document.querySelectorAll('svg :is(animate,animateTransform,animateMotion)[repeatCount="indefinite"]'))) {
      const svg = a.closest('svg');
      if (svg && !svg.animationsPaused()) merken(svg, 'endlose SVG-Animation');
    }
    for (const [el, zeiten] of aenderungen) {
      if (el.isConnected && zeiten.length >= 2 && zeiten[zeiten.length - 1] >= 5000) merken(el, `Skript ändert das Element laufend (${zeiten.length}-mal beobachtet)`);
    }
    // Nur das äußerste Element melden; mehrere Geschwister zu ihrem Elternelement zusammenfassen
    const aeussere = [...treffer].filter(([e]) => ![...treffer.keys()].some((o) => o !== e && o.contains(e)));
    const jeEltern = new Map<Element | null, [Element, string][]>();
    for (const t of aeussere) jeEltern.set(t[0].parentElement, [...(jeEltern.get(t[0].parentElement) ?? []), t]);
    return [...jeEltern].flatMap(([eltern, liste]) =>
      liste.length > 3 && eltern && eltern !== document.body
        ? [{ selektor: selektor(eltern), wie: `${liste.length} bewegte Elemente, z. B. ${liste[0][1]}` }]
        : liste.map(([e, wie]) => ({ selektor: selektor(e), wie })),
    );
  };

  // ---------- 1.2.2 Untertitel ----------
  /** Untertitelspuren, die da sind, aber nicht laden oder leer sind; eingebettete Player */
  const medien = async () => {
    const spuren: { selektor: string; grund: string }[] = [];
    for (const v of Array.from(document.querySelectorAll('video'))) {
      for (const t of Array.from(v.querySelectorAll('track')).filter((x) => x.kind === 'captions')) {
        const vorher = t.track.mode;
        if (t.readyState < 2) {
          await new Promise<void>((ok) => {
            t.addEventListener('load', () => ok(), { once: true });
            t.addEventListener('error', () => ok(), { once: true });
            setTimeout(ok, 3000);
            t.track.mode = 'hidden'; // stößt das Laden an
          });
        }
        const grund = t.readyState === 2 ? (t.track.cues?.length ? '' : 'enthält keinen Untertitel') : 'lässt sich nicht laden';
        t.track.mode = vorher;
        if (grund) spuren.push({ selektor: selektor(t), grund });
      }
    }
    const player = /^https?:\/\/([\w-]+\.)*(youtube(-nocookie)?\.com\/embed|player\.vimeo\.com|dailymotion\.com\/embed|fast\.wistia\.(net|com)\/embed)/i;
    const eingebettet = Array.from(document.querySelectorAll('iframe'))
      .filter((f) => player.test(f.src) || player.test(f.getAttribute('data-src') ?? ''))
      .map((f) => ({ selektor: selektor(f), quelle: new URL(f.src && player.test(f.src) ? f.src : f.getAttribute('data-src')!).host }));
    return { spuren: spuren.slice(0, 15), eingebettet: eingebettet.slice(0, 15) };
  };

  // ---------- 1.3.5 autocomplete ----------
  // Ungültige Werte meldet axe (autocomplete-valid). Diese Wörter lässt axe aber als Ersatz für „aus“ durch:
  const KEIN_WERT = /^(none|false|true|disabled|enabled|undefined|null|xoff|xon)$/;
  const ZWECK =
    /^(name|honorific-(prefix|suffix)|(given|additional|family)-name|nickname|username|(new|current)-password|one-time-code|organization(-title)?|street-address|address-(line[123]|level[1234])|country(-name)?|postal-code|cc-[a-z-]+|transaction-(currency|amount)|language|bday(-(day|month|year))?|sex|url|photo|tel(-[a-z-]+)?|email|impp)$/;
  const PASST: Record<string, RegExp> = {
    email: /^(email|username)$/,
    url: /^(url|photo|impp)$/,
    tel: /^(tel(-[a-z-]+)?|cc-[a-z-]+|one-time-code|postal-code|bday-(day|month|year)|transaction-amount)$/,
    password: /^((new|current)-password|one-time-code|cc-(csc|number))$/,
    date: /^(bday|cc-exp)$/,
    month: /^cc-exp$/,
  };
  const autocompleteFehler = () => {
    const treffer: { selektor: string; wert: string; typ: string; art: 'wert' | 'typ' }[] = [];
    for (const el of Array.from(document.querySelectorAll('input[autocomplete],select[autocomplete],textarea[autocomplete]'))) {
      if (!sichtbar(el) || (el as HTMLInputElement).disabled) continue;
      const wert = (el.getAttribute('autocomplete') ?? '').trim().toLowerCase();
      const typ = el.tagName === 'INPUT' ? (el as HTMLInputElement).type : el.tagName.toLowerCase();
      const zweck = wert.replace(/\s+webauthn$/, '').split(/\s+/).pop() ?? '';
      if (KEIN_WERT.test(wert)) treffer.push({ selektor: selektor(el), wert, typ, art: 'wert' });
      else if (ZWECK.test(zweck) && PASST[typ] && !PASST[typ].test(zweck)) treffer.push({ selektor: selektor(el), wert, typ, art: 'typ' });
    }
    return treffer.slice(0, 15);
  };

  // ---------- 1.1.1 Grafiken ohne Namen ----------
  /** svg ohne Rolle und canvas: für axe unsichtbar. Alles mit Rolle, img, object und Knöpfe prüft axe. */
  const grafikenOhneNamen = () =>
    Array.from(document.querySelectorAll('svg,canvas'))
      .filter((e) => {
        if (!sichtbar(e) || e.parentElement?.closest('svg') || e.hasAttribute('role') || e.closest('[aria-hidden="true"]')) return false;
        if (e.parentElement?.closest('a[href],button,summary,label,[role=img],[role=button],[role=link],[role=presentation]')) return false;
        if (e.getAttribute('aria-label')?.trim() || e.getAttribute('aria-labelledby') || e.getAttribute('title')?.trim()) return false;
        if (Array.from(e.children).some((c) => c.tagName.toLowerCase() === 'title' && c.textContent?.trim())) return false;
        if (e.tagName === 'CANVAS' && (e.textContent?.trim() || e.children.length)) return false;
        // Kleines Symbol neben Text ist in aller Regel Schmuck
        const r = e.getBoundingClientRect();
        return Math.min(r.width, r.height) >= 48 || !(e.parentElement as HTMLElement | null)?.innerText?.trim();
      })
      .slice(0, 15)
      .map((e) => {
        const r = e.getBoundingClientRect();
        return { selektor: selektor(e), art: e.tagName.toLowerCase(), breite: Math.round(r.width), hoehe: Math.round(r.height) };
      });

  // ---------- Gestaltungshinweise (kein WCAG-Bezug) ----------
  const textGestaltung = () => {
    const ueberlauf = new Map<Element, number>();
    const beschnitten = new Map<Element, number>();
    const klein = new Map<Element, number>();
    const lauf = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const bereich = document.createRange();
    for (let n = lauf.nextNode(); n; n = lauf.nextNode()) {
      const text = n.textContent!.trim();
      const eltern = n.parentElement;
      if (!text || !eltern || eltern.closest('script,style,noscript,template,option,svg') || !sichtbar(eltern)) continue;
      bereich.selectNodeContents(n);
      const r = bereich.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      const groesse = parseFloat(getComputedStyle(eltern).fontSize);
      let versteckt = false; // sr-only und weggeklappte Bereiche
      const klemmt: [Element, number][] = [];
      const laeuft: [Element, number][] = [];
      for (let e: Element | null = eltern; e && e !== document.body && e !== document.documentElement; e = e.parentElement) {
        const cs = getComputedStyle(e);
        if (cs.display === 'inline' || cs.display === 'contents') continue;
        const b = e.getBoundingClientRect();
        if (b.width <= 1 || b.height <= 1 || cs.clipPath === 'inset(50%)') {
          versteckt = true;
          break;
        }
        const ragt = r.left < b.right && r.right > b.left && r.top < b.bottom && r.bottom > b.top;
        const quer = Math.max(r.right - b.right, b.left - r.left);
        const hoch = Math.max(r.bottom - b.bottom, b.top - r.top);
        const zu = (o: string) => o === 'hidden' || o === 'clip';
        const rollt = (o: string) => o === 'auto' || o === 'scroll';
        if (zu(cs.overflowX) || zu(cs.overflowY)) {
          if (!ragt) versteckt = true;
          // Auslassungspunkte und line-clamp sind Absicht
          const absicht = cs.textOverflow === 'ellipsis' || (cs.webkitLineClamp && cs.webkitLineClamp !== 'none');
          const mass = Math.max(zu(cs.overflowX) ? quer : 0, zu(cs.overflowY) && hoch > groesse * 0.4 ? hoch : 0);
          if (ragt && !absicht && mass > 2) klemmt.push([e, mass]);
          break;
        }
        if (rollt(cs.overflowX) || rollt(cs.overflowY)) break;
        const hatRand = ['Top', 'Right', 'Bottom', 'Left'].some((s) => parseFloat(cs.getPropertyValue(`border-${s.toLowerCase()}-width`)) >= 1);
        const flaeche = (farbe(cs.backgroundColor)?.[3] ?? 0) > 0 || cs.backgroundImage !== 'none';
        if (ragt && !laeuft.length) {
          if (quer > 2 && (e === eltern || hatRand || flaeche)) laeuft.push([e, quer]);
          else if (hoch > groesse * 0.5 && (hatRand || flaeche)) laeuft.push([e, hoch]);
        }
        if (cs.position === 'absolute' || cs.position === 'fixed') break;
      }
      if (versteckt) continue;
      for (const [e, px] of klemmt) beschnitten.set(e, Math.max(px, beschnitten.get(e) ?? 0));
      if (!klemmt.length) for (const [e, px] of laeuft) ueberlauf.set(e, Math.max(px, ueberlauf.get(e) ?? 0));
      // Lauftext unter 12 px, kurze Beschriftungen unter 11 px
      if (/[\p{L}\p{N}]{2}/u.test(text) && !eltern.closest('sup,sub') && groesse < (text.length > 20 ? 12 : 11)) klein.set(eltern, groesse);
    }
    const liste = (m: Map<Element, number>) => [...m].slice(0, 15).map(([e, px]) => ({ selektor: selektor(e), text: name(e), px: Math.round(px * 10) / 10 }));
    return { ueberlauf: liste(ueberlauf), beschnitten: liste(beschnitten), klein: liste(klein) };
  };
  /** Lage von Element, Geschwistern und Vorfahren. offset* lässt transform außen vor: Anheben per transform verschiebt nichts. */
  let lageVorher: { el: HTMLElement; art: 'selbst' | 'nachbar' | 'vorfahr'; m: number[] }[] = [];
  const masse = (e: HTMLElement) => [e.offsetLeft, e.offsetTop, e.offsetWidth, e.offsetHeight];
  const lageMerken = (id: string) => {
    const el = perId(id) as HTMLElement | null;
    lageVorher = [];
    if (!el || el.offsetWidth === undefined) return;
    lageVorher.push({ el, art: 'selbst', m: masse(el) });
    for (let e: HTMLElement | null = el, tiefe = 0; e && e !== document.body && tiefe < 4; e = e.parentElement, tiefe++) {
      if (tiefe) lageVorher.push({ el: e, art: 'vorfahr', m: masse(e) });
      for (const g of Array.from(e.parentElement?.children ?? []).slice(0, 24) as HTMLElement[])
        if (g !== e && g.offsetWidth) lageVorher.push({ el: g, art: 'nachbar', m: masse(g) });
    }
  };
  /** Größte Verschiebung seit lageMerken; eigene Position zählt nicht, eigene Größe schon */
  const lageVergleichen = () => {
    let max = { px: 0, selektor: '' };
    for (const { el, art, m } of lageVorher) {
      if (!el.isConnected || !el.offsetWidth) continue;
      const d = masse(el).map((v, i) => Math.abs(v - m[i]));
      const px = Math.max(...(art === 'nachbar' ? d : d.slice(2)));
      if (px > max.px) max = { px, selektor: selektor(el) };
    }
    return max;
  };

  // ---------- 3.2.6 Konsistente Hilfe ----------
  const hilfeSignatur = () => {
    const muster = /hilfe|kontakt|support|faq|help|contact|chat/i;
    const kandidaten = Array.from(document.querySelectorAll('a[href],button')).filter(
      (e) =>
        sichtbar(e) &&
        (muster.test(name(e)) || /^(mailto|tel):/i.test(e.getAttribute('href') || '')),
    );
    // Position relativ zu anderen wiederkehrenden Bereichen: Landmark + Reihenfolge darin
    return kandidaten.slice(0, 5).map((e) => {
      const lm = e.closest('header,nav,main,aside,footer,[role=banner],[role=navigation],[role=main],[role=contentinfo]');
      const bereich = lm ? (lm.getAttribute('role') || lm.tagName.toLowerCase()) : 'body';
      return { name: name(e), href: e.getAttribute('href') || '', bereich, selektor: selektor(e) };
    });
  };

  // ---------- Live-Regionen (4.1.3) ----------
  const liveTexte = () =>
    Array.from(document.querySelectorAll('[aria-live],[role=alert],[role=status],[role=log]'))
      .map((e) => e.textContent?.trim() ?? '')
      .join('|');

  w.__a11y = {
    nichtTextKontrast,
    sichtbarMerken,
    neuSichtbar,
    istSichtbar,
    hoverZiele,
    hilfeSignatur,
    liveTexte,
    linkTexte,
    pdfLinks,
    bewegungBeobachten,
    bewegteBilder,
    bewegungErgebnis,
    medien,
    autocompleteFehler,
    grafikenOhneNamen,
    textGestaltung,
    lageMerken,
    lageVergleichen,
    hintergrundIstDunkel: () => {
      const c = hintergrund(document.body);
      return c ? luminanz(c) < 0.2 : false;
    },
    tabbableAnzahl: () => tabbables().length,
    fokusInfo,
    perId,
    selektor,
    klickbarOhneTastatur,
    abgeschnitten,
    ueberbreite,
    einfuegenBlockiert,
    scrollZu: (id: string) => {
      const el = perId(id);
      el?.scrollIntoView({ block: 'center', inline: 'center' });
      const r = el?.getBoundingClientRect();
      return r ? { x: r.left, y: r.top, breite: r.width, hoehe: r.height } : null;
    },
    fokusSetzen: (id: string | null) => {
      if (id === null) {
        // Startpunkt der Tab-Navigation an den Seitenanfang setzen
        (document.activeElement as HTMLElement | null)?.blur?.();
        window.scrollTo(0, 0);
        document.body.tabIndex = -1;
        document.body.focus({ preventScroll: true });
        document.body.removeAttribute('tabindex');
        return;
      }
      (perId(id) as HTMLElement | null)?.focus({ preventScroll: true });
    },
    blur: () => (document.activeElement as HTMLElement | null)?.blur?.(),
  };
}

// Typen für page.evaluate
export interface FokusSchritt {
  body: false;
  id: string;
  selektor: string;
  name: string;
  tag: string;
  fixiert: boolean;
  x: number;
  y: number;
  breite: number;
  hoehe: number;
  verdeckt: boolean;
  verdecktDurch?: string;
  skipLink: boolean;
  inMain: boolean;
  modal: string | null;
  url: string;
}
export type FokusInfo = FokusSchritt | { body: true };
