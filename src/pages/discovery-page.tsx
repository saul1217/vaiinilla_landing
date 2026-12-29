import { Fragment, useEffect, useMemo, useState, type CSSProperties } from 'react';
import { GuestOrdersBanner } from '../components/guest-orders-banner';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AlumnoPageHeader } from '../components/alumno-brand';
import { AppShell } from '../components/app-shell';
import { useAuth } from '../context/auth-context';
import { api } from '../lib/api';
import { errorMessage } from '../lib/api-error';
import { enableGuestExplore } from '../lib/guest-explore';
import { lastPlaceSlug, rememberPlace } from '../lib/last-place';
import { rememberSpace, scannedSpace } from '../lib/space-session';
import type { PublicEstablishment } from '../types/api';
import { LoadingSkeleton } from '../components/loading-skeleton';
import { TableCodeSheet } from '../components/table-code-sheet';
import { PlaceEntry } from '../components/place-entry';
import { PedirIntro } from '../components/pedir-intro';

type EntrySheet = 'qr' | 'code' | 'nfc' | null;

function entrySheetFromParam(value: string | null): EntrySheet {
  if (value === 'qr' || value === 'codigo' || value === 'code') return value === 'qr' ? 'qr' : 'code';
  if (value === 'nfc') return 'nfc';
  return null;
}

export function DiscoveryPage() {
  const { ready } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const entrySheet = entrySheetFromParam(searchParams.get('entrada'));
  const focusSearch = searchParams.get('entrada') === 'buscar';
  const [query, setQuery] = useState('');
  const [items, setItems] = useState<PublicEstablishment[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tableCode, setTableCode] = useState('');
  const [codeSheetOpen, setCodeSheetOpen] = useState(false);
  const [clientId, setClientId] = useState('');
  const [resolving, setResolving] = useState(false);
  const [step, setStep] = useState<'list' | 'picker'>('list');

  // Switching between the list and the place step is a new screen: start at the top.
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [step]);
  const [location, setLocation] = useState<{ latitud: number; longitud: number } | null>(null);
  const [locating, setLocating] = useState(false);
  const [locationMessage, setLocationMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!ready) return;
    enableGuestExplore();
  }, [ready]);

  useEffect(() => {
    if (!focusSearch || step !== 'list') return;
    const node = document.getElementById('search-places');
    node?.focus();
  }, [focusSearch, step, ready]);

  // La app instalada arranca en /pedir. Si el teléfono la cerró a medio pedido (por ejemplo
  // al ir a Google a entrar), quien escaneó una mesa vuelve a su menú en lugar de elegir lugar.
  // Solo al abrir la app: si llegó aquí navegando (Cambiar tienda) se queda en el selector.
  useEffect(() => {
    const openedHere = (window.history.state as { idx?: number } | null)?.idx === 0;
    const space = scannedSpace();
    if (openedHere && space) void navigate(`/e/${space.slug}`, { replace: true });
  }, [navigate]);

  useEffect(() => {
    let active = true;
    const handle = window.setTimeout(
      () => {
        setLoading(true);
        void api
          .listEstablishments(query, undefined, 50, location ?? undefined)
          .then((result) => {
            if (!active) return;
            setItems(result.establishments);
            setError(null);
            // Nada viene desplegado: el detalle de un lugar se abre bajo su card al tocarla.
            setSelectedId((current) =>
              current && result.establishments.some((item) => item.id === current) ? current : null,
            );
          })
          .catch((cause: unknown) => {
            if (!active) return;
            setError(errorMessage(cause));
          })
          .finally(() => {
            if (active) setLoading(false);
          });
      },
      query ? 250 : 0,
    );
    return () => {
      active = false;
      window.clearTimeout(handle);
    };
  }, [location, query]);

  const selected = useMemo(() => items.find((item) => item.id === selectedId) ?? null, [items, selectedId]);
  const recommended = useMemo(() => {
    const remembered = lastPlaceSlug();
    return items.find((item) => item.slug === remembered) ?? items[0] ?? null;
  }, [items]);
  const orderedItems = useMemo(() => {
    const remembered = lastPlaceSlug();
    return [...items].sort((a, b) => Number(b.slug === remembered) - Number(a.slug === remembered));
  }, [items]);

  async function resolveTableCode() {
    if (!tableCode.trim()) {
      setError('Escribe el código de la mesa.');
      return;
    }
    setResolving(true);
    setError(null);
    try {
      const resolved = await api.resolveSpace(tableCode.trim(), selected?.slug);
      rememberPlace(resolved.establecimiento_slug);
      rememberSpace({
        slug: resolved.establecimiento_slug,
        espacioId: resolved.espacio_id,
        nombre: resolved.espacio_nombre,
        tipo: resolved.espacio_tipo ?? undefined,
        // El código resolvió por igualdad: es el token del espacio y sirve para unirse.
        qrToken: tableCode.trim(),
      });
      void navigate(`/e/${resolved.establecimiento_slug}`);
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setResolving(false);
    }
  }

  function openPicker(place: PublicEstablishment | null = selected) {
    if (!place) return;
    setSelectedId(place.id);
    setError(null);
    setClientId(sessionStorage.getItem(`vaiinilla.buyer.client-id.${place.slug}`) ?? '');
    setStep('picker');
  }

  // La card despliega el detalle del lugar justo debajo de ella; tocarla otra vez lo cierra.
  function togglePlace(place: PublicEstablishment) {
    const opening = selectedId !== place.id;
    setSelectedId(opening ? place.id : null);
    if (!opening) return;
    // Si se cerró un detalle que estaba arriba, la card sube: se trae de vuelta a la vista.
    window.requestAnimationFrame(() => {
      const card = document.getElementById(`place-card-${place.id}`);
      if (card && card.getBoundingClientRect().top < 0) card.scrollIntoView?.({ block: 'start', behavior: 'smooth' });
    });
  }

  // «Entrar al menú» abre el menú directo; solo el lugar que pide identificador pasa antes por el paso.
  function enterPlace(place: PublicEstablishment) {
    if (place.identificador_cliente_obligatorio) {
      openPicker(place);
      return;
    }
    rememberPlace(place.slug);
    void navigate(`/e/${place.slug}`);
  }

  function continueToMenu() {
    if (!selected) return;
    if (selected.identificador_cliente_obligatorio && !clientId.trim()) {
      setError(`Captura tu ${selected.identificador_cliente_etiqueta.toLowerCase()} para continuar.`);
      return;
    }
    if (clientId.trim()) {
      sessionStorage.setItem(`vaiinilla.buyer.client-id.${selected.slug}`, clientId.trim());
    }
    rememberPlace(selected.slug);
    void navigate(`/e/${selected.slug}`);
  }

  function useMyLocation() {
    if (!navigator.geolocation) {
      setLocationMessage('Tu navegador no permite ordenar por cercanía.');
      return;
    }
    setLocating(true);
    setLocationMessage(null);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLocation({
          latitud: Number(position.coords.latitude.toFixed(6)),
          longitud: Number(position.coords.longitude.toFixed(6)),
        });
        setLocationMessage('Mostrando lugares cercanos a ti.');
        setLocating(false);
      },
      () => {
        setLocationMessage('No compartiste tu ubicación. Puedes buscar por nombre.');
        setLocating(false);
      },
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 300000 },
    );
  }

  // Con la misma barra y el mismo main que la lista: al quedar lista la sesión el contenedor no
  // se recorre (Lighthouse lo contaba como layout shift en /pedir).
  if (!ready) {
    return (
      <AppShell tab="menu">
        <main id="main-content" className="alumno-main alumno-main--discover">
          <p role="status">Preparando la lista…</p>
          <PedirIntro heading="h1" />
        </main>
      </AppShell>
    );
  }

  if (step === 'picker' && selected) {
    return (
      <AppShell tab="menu">
        <main id="main-content" className="alumno-main alumno-main--picker">
          <AlumnoPageHeader
            kicker="Lugar"
            title={selected.nombre}
            back={{ onClick: () => setStep('list'), label: 'Volver' }}
            lead={
              selected.identificador_cliente_obligatorio
                ? `Este lugar pide ${selected.identificador_cliente_etiqueta.toLowerCase()}.`
                : 'Acceso libre. Puedes abrir el menú o escribir el número de tu mesa.'
            }
          />
          {error ? <p className="alumno-error">{error}</p> : null}
          <div className="alumno-picker">
            <div>
              {selected.identificador_cliente_obligatorio ? (
                <label className="alumno-field">
                  {selected.identificador_cliente_etiqueta}
                  <input value={clientId} onChange={(event) => setClientId(event.target.value)} autoComplete="off" />
                </label>
              ) : null}
              <button className="alumno-btn alumno-btn--lime" type="button" onClick={continueToMenu}>
                Abrir menú
              </button>
            </div>
            <div className="alumno-card">
              <h2>Mesa</h2>
              <p className="alumno-muted">
                Si ya estás sentado, escribe los 4 números que ves en la mesa o en el papel del mesero.
              </p>
              <button className="alumno-btn alumno-btn--ghost" type="button" onClick={() => setCodeSheetOpen(true)}>
                Usar código de mesa
              </button>
            </div>
          </div>
        </main>
        {codeSheetOpen ? (
          <TableCodeSheet
            code={tableCode}
            resolving={resolving}
            error={error}
            onChange={(next) => setTableCode(next.replace(/\D/g, ''))}
            onConfirm={() => void resolveTableCode()}
            onClosed={() => setCodeSheetOpen(false)}
          />
        ) : null}
      </AppShell>
    );
  }

  return (
    <AppShell tab="menu">
      <main id="main-content" className="alumno-main alumno-main--discover">
        <GuestOrdersBanner />
        <div className="alumno-deskhead">
          <AlumnoPageHeader kicker="Hoy" title="¿Dónde comemos?" />
        </div>
        {error ? <p className="alumno-error">{error}</p> : null}
        <PlaceEntry prominent autoOpen={entrySheet} />
        <div className="alumno-discovery-tools">
          <div className="alumno-search-wrap">
            <SearchIcon />
            <label className="sr-only" htmlFor="search-places">
              Buscar restaurante
            </label>
            <input
              id="search-places"
              className="alumno-search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Buscar restaurante por nombre"
              autoComplete="off"
            />
          </div>
          {locationMessage ? (
            <span className="alumno-location-note" role="status">
              {locationMessage}
            </span>
          ) : null}
          <button
            className={location ? 'alumno-location-btn is-on' : 'alumno-location-btn'}
            type="button"
            onClick={useMyLocation}
            disabled={locating}
            title="La ubicación es opcional; sirve para ordenar los restaurantes por cercanía."
          >
            <LocationIcon />
            {locating ? 'Buscando lugares…' : location ? 'Cerca de mí' : 'Usar mi ubicación'}
          </button>
        </div>
        <div className="alumno-discovery">
          <div className="alumno-discovery__list">
            {/* El esqueleto ocupa el lugar de la lista: al llegar los lugares nada se recorre hacia arriba. */}
            {loading && items.length === 0 ? (
              <LoadingSkeleton shape="places" label="Cargando establecimientos…" />
            ) : !loading && items.length === 0 && !error ? (
              query ? (
                <div className="alumno-empty">
                  <img src="/vaini/cutout-frente-512.webp" alt="" />
                  <p>No encontramos ese restaurante. Si ya estás ahí, escribe los 4 números de tu mesa.</p>
                </div>
              ) : null
            ) : (
              <div className="alumno-radio-list alumno-arrive" role="group" aria-label="Establecimientos">
                {orderedItems.map((place) => {
                  const isRecommended = recommended?.id === place.id;
                  const access = place.identificador_cliente_obligatorio
                    ? place.identificador_cliente_etiqueta
                    : 'Acceso libre';
                  const open = selected?.id === place.id;
                  return (
                    <Fragment key={place.id}>
                      <button
                        id={`place-card-${place.id}`}
                        type="button"
                        className={open ? 'alumno-radio alumno-discovery-card is-on' : 'alumno-radio alumno-discovery-card'}
                        aria-expanded={open}
                        aria-controls={open ? `place-detail-${place.id}` : undefined}
                        onClick={() => togglePlace(place)}
                      >
                        <span className="alumno-place-thumb" aria-hidden="true">
                          <PlaceImage src={place.imagen_url} alt="" loading="lazy" />
                        </span>
                        <span className="alumno-radio__body">
                          <span className="alumno-place-kicker">
                            {location ? 'Cerca de ti' : isRecommended ? 'Recomendado para ti' : 'Establecimiento'}
                          </span>
                          <strong>{place.nombre}</strong>
                          <span className="alumno-radio__meta">
                            <span className="alumno-status-dot" aria-hidden="true" />
                            {access}
                          </span>
                        </span>
                        <span className="alumno-discovery-card__menu">
                          Ver menú <span aria-hidden="true">{open ? '↑' : '↓'}</span>
                        </span>
                      </button>
                      {open ? <PlaceDetail place={place} onEnter={() => enterPlace(place)} /> : null}
                    </Fragment>
                  );
                })}
              </div>
            )}
          </div>
        </div>
        {/* Aparece cuando ya hay lista (o error): mientras carga quedaría a la vista y la lista lo empujaría
            hacia abajo. El HTML prerenderizado de /pedir ya lo trae para los buscadores. */}
        {loading && items.length === 0 ? null : <PedirIntro />}
      </main>
    </AppShell>
  );
}

// Detalle del lugar desplegado bajo su card: foto, datos, redes, videos y la entrada al menú.
function PlaceDetail({ place: selected, onEnter }: { place: PublicEstablishment; onEnter: () => void }) {
  return (
    <section
      id={`place-detail-${selected.id}`}
      className="alumno-sticky-cafe alumno-sticky-cafe--inline"
      aria-label={`Detalle de ${selected.nombre}`}
    >
      <div className="alumno-place-hero">
        <PlaceImage src={selected.imagen_url} alt={`${selected.nombre} en Vaiinilla`} />
        <span className="alumno-place-badge">Menú disponible</span>
      </div>
      <div className="alumno-sticky-cafe__content">
        <p>Tu próximo antojo</p>
        <strong>{selected.nombre}</strong>
        {selected.descripcion ? <span>{selected.descripcion}</span> : null}
        <div className="alumno-place-facts">
          <span>
            <span className="alumno-status-dot" aria-hidden="true" />{' '}
            {selected.identificador_cliente_obligatorio
              ? `Pide ${selected.identificador_cliente_etiqueta.toLowerCase()}`
              : 'Acceso libre'}
          </span>
          {selected.direccion ? <span>⌖ {selected.direccion}</span> : null}
          {selected.horario ? <span>◷ {selected.horario}</span> : null}
        </div>
        {selected.instagram_url ||
        selected.facebook_url ||
        selected.tiktok_url ||
        selected.whatsapp_url ||
        selected.sitio_web_url ? (
          <div className="alumno-place-socials" aria-label="Redes y enlaces del establecimiento">
            {selected.instagram_url ? (
              <SocialLink href={selected.instagram_url} label="Instagram" kind="instagram" />
            ) : null}
            {selected.facebook_url ? (
              <SocialLink href={selected.facebook_url} label="Facebook" kind="facebook" />
            ) : null}
            {selected.tiktok_url ? (
              <SocialLink href={selected.tiktok_url} label="TikTok" kind="tiktok" />
            ) : null}
            {selected.whatsapp_url ? (
              <SocialLink href={selected.whatsapp_url} label="WhatsApp" kind="whatsapp" />
            ) : null}
            {selected.sitio_web_url ? (
              <SocialLink href={selected.sitio_web_url} label="Sitio web" kind="website" />
            ) : null}
          </div>
        ) : null}
        {selected.videos_local?.length ? (
          <div className="alumno-place-videos">
            <p className="alumno-place-kicker">Videos del local</p>
            <ul>
              {selected.videos_local.map((video, index) => (
                <li key={`${index}-${video.url}`}>
                  <a href={video.url} target="_blank" rel="noopener noreferrer">
                    {video.titulo}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        <button className="alumno-btn alumno-btn--lime" type="button" onClick={onEnter}>
          Entrar al menú
        </button>
      </div>
    </section>
  );
}

function SearchIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="currentColor"
        d="M10.5 3a7.5 7.5 0 0 1 5.9 12.13l3.74 3.73-1.28 1.28-3.73-3.74A7.5 7.5 0 1 1 10.5 3Zm0 2a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11Z"
      />
    </svg>
  );
}

const VAINI_PLACEHOLDER = '/vaini/cutout-frente-512.webp';

function PlaceImage({ src, alt, loading }: { src?: string | null; alt: string; loading?: 'lazy' }) {
  const [imageSrc, setImageSrc] = useState(src || VAINI_PLACEHOLDER);

  useEffect(() => {
    setImageSrc(src || VAINI_PLACEHOLDER);
  }, [src]);

  return <img src={imageSrc} alt={alt} loading={loading} decoding="async" onError={() => setImageSrc(VAINI_PLACEHOLDER)} />;
}

type SocialKind = 'instagram' | 'facebook' | 'tiktok' | 'whatsapp' | 'website';
function SocialLink({ href, label, kind }: { href: string; label: string; kind: SocialKind }) {
  return (
    <a
      className={`alumno-social-link alumno-social-link--${kind}`}
      href={href}
      target="_blank"
      rel="noreferrer"
      aria-label={`Abrir ${label}`}
      title={label}
      style={{ '--social-color': socialColor(kind) } as CSSProperties}
    >
      <SocialIcon kind={kind} />
      <span className="sr-only">{label}</span>
    </a>
  );
}
function socialColor(kind: SocialKind) {
  return { instagram: '#E4405F', facebook: '#1877F2', tiktok: '#69C9D0', whatsapp: '#25D366', website: '#B4E04D' }[
    kind
  ];
}
function SocialIcon({ kind }: { kind: SocialKind }) {
  if (kind === 'instagram')
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <rect x="3" y="3" width="18" height="18" rx="5" fill="none" stroke="currentColor" strokeWidth="2" />
        <circle cx="12" cy="12" r="4" fill="none" stroke="currentColor" strokeWidth="2" />
        <circle cx="17.5" cy="6.5" r="1" fill="currentColor" />
      </svg>
    );
  if (kind === 'facebook')
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path fill="currentColor" d="M14 8h3V4h-3c-3.31 0-5 1.79-5 5v3H6v4h3v4h4v-4h3.2l.8-4H13V9c0-.67.33-1 1-1Z" />
      </svg>
    );
  if (kind === 'tiktok')
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path
          fill="currentColor"
          d="M14.2 3h3.1c.28 1.74 1.25 2.83 2.7 3.2v3.13c-1.05-.02-2.02-.29-2.83-.77v6.25A6.18 6.18 0 1 1 11 8.67v3.24a2.94 2.94 0 1 0 2.94 2.9V3h.26Z"
        />
      </svg>
    );
  if (kind === 'whatsapp')
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path
          fill="currentColor"
          d="M12 3a8.8 8.8 0 0 0-7.6 13.25L3 21l4.9-1.28A8.8 8.8 0 1 0 12 3Zm0 15.95a7.1 7.1 0 0 1-3.62-.99l-.26-.16-2.9.76.77-2.82-.17-.28A7.1 7.1 0 1 1 12 18.95Zm3.9-5.3c-.21-.1-1.24-.61-1.43-.68-.19-.07-.33-.1-.47.1-.14.2-.54.68-.66.82-.12.14-.24.15-.45.05-.21-.1-.87-.32-1.66-1.03-.61-.54-1.03-1.2-1.15-1.4-.12-.2-.01-.31.09-.41.09-.09.21-.24.31-.36.1-.12.14-.2.21-.34.07-.14.04-.26-.02-.36-.05-.1-.47-1.13-.65-1.55-.17-.4-.34-.35-.47-.36h-.4c-.14 0-.36.05-.55.26-.19.2-.72.7-.72 1.72s.74 2 .84 2.14c.1.14 1.46 2.23 3.54 3.13.49.21.87.34 1.17.44.49.16.94.14 1.3.08.4-.06 1.24-.51 1.41-1 .17-.5.17-.92.12-1.01-.05-.09-.19-.14-.4-.24Z"
        />
      </svg>
    );
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.8"
        d="M3.5 5.5h17v13h-17zM4 6l8 6 8-6"
      />
    </svg>
  );
}

function LocationIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.8"
        d="M12 21s7-6.14 7-12A7 7 0 0 0 5 9c0 5.86 7 12 7 12Z"
      />
      <circle cx="12" cy="9" r="2.3" fill="none" stroke="currentColor" strokeWidth="1.8" />
    </svg>
  );
}
