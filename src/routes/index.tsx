import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState, useEffect } from "react";
import {
  HORAS,
  SERVICIOS,
  formatFechaLarga,
  formatPesos,
  nombreServicio,
} from "@/lib/barber-store";
import { supabase } from "@/lib/supabase";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "BarberStudio Medellín — Reserva tu turno online" },
      {
        name: "description",
        content:
          "Agenda tu corte o perfilado de barba en BarberStudio El Poblado. Elige barbero, servicio y hora disponible en segundos. Pago en el local.",
      },
      { property: "og:title", content: "BarberStudio — Reserva tu turno" },
      {
        property: "og:description",
        content: "Corte Tradicional, Perfilado de Barba y Combo. Agenda tu hora sin llamadas.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Reserva,
});

const WHATSAPP_NUMERO_DEFAULT = "573001234567";

const DIAS_SEMANA = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];

const TESTIMONIOS = [
  {
    nombre: "Juan Pérez",
    comentario: "Excelente servicio, quedé como nuevo. El mejor corte de El Poblado sin duda.",
  },
  {
    nombre: "Felipe Gómez",
    comentario: "Muy puntual, me atendieron a la hora exacta de mi turno. Los recomiendo.",
  },
  {
    nombre: "Andrés Rincón",
    comentario: "El combo corte + barba es brutal, y apartando por la web no pierdo ni un minuto.",
  },
];

const FAQS = [
  {
    pregunta: "¿Cómo puedo cancelar o reprogramar mi turno?",
    respuesta: "Escríbenos directamente al WhatsApp con 2 horas de anticipación.",
  },
  {
    pregunta: "¿Qué medios de pago aceptan?",
    respuesta: "Efectivo, Nequi y Daviplata en el local.",
  },
];

function getLocalHoyISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate(),
  ).padStart(2, "0")}`;
}

function proximosDias(cantidad: number) {
  const base = new Date();
  return Array.from({ length: cantidad }, (_, i) => {
    const d = new Date(base);
    d.setDate(d.getDate() + i);
    return {
      iso: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
        d.getDate(),
      ).padStart(2, "0")}`,
      dia: DIAS_SEMANA[d.getDay()],
      num: d.getDate(),
    };
  });
}

function Reserva() {
  const dias = useMemo(() => proximosDias(7), []);
  const [servicioId, setServicioId] = useState("corte");
  const [barberoId, setBarberoId] = useState("cualquiera");
  const [fecha, setFecha] = useState(getLocalHoyISO());
  const [hora, setHora] = useState<string | null>(null);
  const [nombre, setNombre] = useState("");
  const [telefono, setTelefono] = useState("");
  const [error, setError] = useState("");
  const [listo, setListo] = useState<{
    hora: string;
    barbero: string;
    servicio: string;
    precio: number;
  } | null>(null);

  const [empresa, setEmpresa] = useState<any>(null);
  const [cargandoEmpresa, setCargandoEmpresa] = useState(true);
  const [turnos, setTurnos] = useState<any[]>([]);
  const [barberosDB, setBarberosDB] = useState<any[]>([]);

  const cargarDatos = async (empresaActual?: any) => {
    let emp = empresaActual;

    if (!emp) {
      const params = new URLSearchParams(window.location.search);
      const slug = params.get("empresa") || "el-poblado";

      const { data: empData } = await supabase
        .from("empresas")
        .select("*")
        .eq("slug", slug)
        .single();

      emp = empData;
      setEmpresa(empData);
      setCargandoEmpresa(false);
    }

    if (!emp || emp.estado === "suspendida") return;

    // LLAMADO SEGURO: Filtrado por empresa_id
    const { data: turnosData } = await supabase.rpc("turnos_ocupados", {
      p_empresa_id: emp.id,
    });
    if (turnosData) setTurnos(turnosData);

    // Barberos activos de esta empresa
    const { data: barberosData } = await supabase
      .from("barberos")
      .select("*")
      .eq("empresa_id", emp.id)
      .eq("activo", true);
    if (barberosData) setBarberosDB(barberosData);
  };

  useEffect(() => {
    cargarDatos();
  }, []);

  if (cargandoEmpresa) {
    return (
      <main className="mx-auto flex min-h-screen max-w-md items-center justify-center px-5">
        <p className="text-sm text-muted-foreground">Cargando barbería...</p>
      </main>
    );
  }

  if (!empresa || empresa.estado === "suspendida") {
    return (
      <main className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center px-5 text-center">
        <h1 className="gold-text text-3xl font-bold">BARBERSTUDIO</h1>
        <p className="mt-3 text-sm text-muted-foreground">
          Esta barbería no existe o se encuentra temporalmente suspendida.
        </p>
        <Link
          to="/admin"
          className="mt-5 rounded-lg border border-border px-4 py-2 text-xs font-semibold text-muted-foreground"
        >
          Acceso Barberos
        </Link>
      </main>
    );
  }

  const whatsappNumero = empresa.whatsapp || WHATSAPP_NUMERO_DEFAULT;
  const whatsappLink = `https://wa.me/${whatsappNumero}?text=${encodeURIComponent(
    `Hola ${empresa.nombre}, tengo una duda sobre mi turno.`,
  )}`;

  const esHoraPasada = (f: string, h: string) => {
    const hoyLocal = getLocalHoyISO();
    if (f !== hoyLocal) return false;
    const [horaH, minH] = h.split(":").map(Number);
    const ahora = new Date();
    if (horaH < ahora.getHours()) return true;
    if (horaH === ahora.getHours() && minH <= ahora.getMinutes()) return true;
    return false;
  };

  const estaOcupadoUuid = (f: string, h: string, bUuid: string) =>
    turnos.some(
      (t) =>
        t.fecha === f &&
        t.hora?.substring(0, 5) === h &&
        t.barbero_id === bUuid &&
        t.estado !== "Cancelada",
    );

  const horaDisponible = (h: string) => {
    if (esHoraPasada(fecha, h)) return false;
    if (barberosDB.length === 0) return false;
    if (barberoId === "cualquiera") {
      return barberosDB.some((b) => !estaOcupadoUuid(fecha, h, b.id));
    }
    return !estaOcupadoUuid(fecha, h, barberoId);
  };

  const nombreBarberoUuid = (uuid: string) => {
    const b = barberosDB.find((item) => item.id === uuid);
    return b ? b.nombre : "Barbero";
  };

  const confirmar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hora) return setError("Selecciona una hora disponible.");
    if (nombre.trim().length < 3) return setError("Escribe tu nombre completo.");
    if (telefono.replace(/\D/g, "").length < 7) return setError("Escribe un teléfono válido.");

    let asignadoUuid = "";
    if (barberoId === "cualquiera") {
      const libre = barberosDB.find((b) => !estaOcupadoUuid(fecha, hora, b.id));
      if (!libre) return setError("Ese turno se acabó de ocupar, elige otra hora.");
      asignadoUuid = libre.id;
    } else {
      if (estaOcupadoUuid(fecha, hora, barberoId)) return setError("Ese turno ya está ocupado.");
      asignadoUuid = barberoId;
    }

    const servicioObj = SERVICIOS.find((s) => s.id === servicioId);

    const { error: dbError } = await supabase.from("turnos").insert([
      {
        empresa_id: empresa.id,
        fecha,
        hora,
        barbero_id: asignadoUuid,
        servicio: servicioObj?.nombre || servicioId,
        precio: servicioObj?.precio || 0,
        cliente_nombre: nombre.trim(),
        cliente_telefono: telefono.trim(),
        estado: "Pendiente",
        es_walk_in: false,
      },
    ]);

    if (dbError) {
      return setError(`Error de Supabase: ${dbError.message}`);
    }

    cargarDatos(empresa);
    setError("");
    setListo({
      hora,
      barbero: nombreBarberoUuid(asignadoUuid),
      servicio: servicioObj?.nombre || servicioId,
      precio: servicioObj?.precio || 0,
    });
    setNombre("");
    setTelefono("");
    setHora(null);
  };

  return (
    <main className="mx-auto min-h-screen w-full max-w-2xl px-5 pb-16 relative">
      <header className="flex items-center justify-between py-6">
        <div>
          <p className="text-xs tracking-[0.35em] text-primary">
            BARBERÍA & ESTILO TRADICIONAL EN MEDELLÍN
          </p>
          <h1 className="gold-text text-4xl uppercase">{empresa.nombre}</h1>
        </div>
        <Link
          to="/admin"
          className="shrink-0 rounded-lg border border-border px-4 py-2.5 text-sm font-semibold text-muted-foreground"
        >
          Acceso Barberos
        </Link>
      </header>

      <section className="card-surface p-5">
        <h2 className="text-2xl">Reserva tu turno</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Sin llamadas ni cuadernos: elige servicio, barbero y hora.
        </p>
      </section>

      {/* MODAL DE CONFIRMACIÓN ÉPICO */}
      {listo && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm animate-fade-in">
          <div className="w-full max-w-md rounded-2xl border border-primary/40 bg-card p-6 text-center shadow-2xl">
            <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-primary/20 text-primary border border-primary/50 shadow-gold">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" className="h-8 w-8">
                <polyline points="20 6 9 17 4 12"></polyline>
              </svg>
            </div>
            <h3 className="gold-text text-3xl font-bold">¡Turno Confirmado!</h3>
            <p className="mt-1 text-xs tracking-wider text-primary uppercase">{empresa.nombre}</p>

            <div className="my-5 rounded-xl border border-border bg-secondary/50 p-4 text-left space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Fecha:</span>
                <span className="font-semibold capitalize">{formatFechaLarga(fecha)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Hora:</span>
                <span className="font-semibold text-primary">{listo.hora}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Barbero:</span>
                <span className="font-semibold">{listo.barbero}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Servicio:</span>
                <span className="font-semibold">{listo.servicio}</span>
              </div>
              <div className="flex justify-between border-t border-border pt-2">
                <span className="text-muted-foreground">Total en local:</span>
                <span className="font-bold text-primary">{formatPesos(listo.precio)}</span>
              </div>
            </div>

            <p className="text-xs text-muted-foreground mb-6">
              Te esperamos 5 minutos antes en el local. El pago se realiza directamente allí.
            </p>

            <button
              type="button"
              onClick={() => setListo(null)}
              className="w-full rounded-xl bg-primary py-3.5 text-base font-bold text-primary-foreground shadow-gold transition hover:brightness-110"
            >
              ¡Entendido, allá estaré!
            </button>
          </div>
        </div>
      )}

      <Bloque titulo="1. Elige tu servicio">
        <div className="space-y-3">
          {SERVICIOS.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setServicioId(s.id)}
              className={`flex w-full items-center justify-between gap-3 rounded-xl border p-4 text-left transition ${
                servicioId === s.id
                  ? "border-primary bg-primary/10 shadow-gold"
                  : "border-border bg-card"
              }`}
            >
              <span>
                <span className="block font-semibold">{s.nombre}</span>
                <span className="block text-xs text-muted-foreground">{s.descripcion}</span>
                <span className="mt-1 block text-xs text-muted-foreground">{s.duracion} minutos</span>
              </span>
              <span className="shrink-0 font-semibold text-primary">{formatPesos(s.precio)}</span>
            </button>
          ))}
        </div>
      </Bloque>

      <Bloque titulo="2. ¿Con quién quieres tu turno?">
        {barberosDB.length === 0 ? (
          <p className="card-surface p-4 text-sm text-muted-foreground">
            Esta barbería aún no tiene barberos disponibles.
          </p>
        ) : (
          <div className="grid grid-cols-2 gap-3">
            {[
              { id: "cualquiera", nombre: "Cualquiera", especialidad: "El primero disponible" },
              ...barberosDB,
            ].map((b) => (
              <button
                key={b.id}
                type="button"
                onClick={() => setBarberoId(b.id)}
                className={`rounded-xl border p-4 text-left transition ${
                  barberoId === b.id ? "border-primary bg-primary/10" : "border-border bg-card"
                }`}
              >
                <span className="block font-semibold">{b.nombre}</span>
                <span className="block text-xs text-muted-foreground">
                  {b.especialidad || "Barbero"}
                </span>
              </button>
            ))}
          </div>
        )}
      </Bloque>

      <Bloque titulo="3. Fecha y hora">
        <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-2">
          {dias.map((d) => (
            <button
              key={d.iso}
              type="button"
              onClick={() => {
                setFecha(d.iso);
                setHora(null);
              }}
              className={`min-w-16 rounded-xl border px-3 py-3 text-center transition ${
                fecha === d.iso ? "border-primary bg-primary/10" : "border-border bg-card"
              }`}
            >
              <span className="block text-xs uppercase text-muted-foreground">{d.dia}</span>
              <span className="block text-lg font-semibold">{d.num}</span>
            </button>
          ))}
        </div>
        <div className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-4">
          {HORAS.map((h) => {
            const libre = horaDisponible(h);
            return (
              <button
                key={h}
                type="button"
                disabled={!libre}
                onClick={() => setHora(h)}
                className={`rounded-lg border py-3 text-sm font-semibold transition ${
                  hora === h
                    ? "border-primary bg-primary text-primary-foreground"
                    : libre
                      ? "border-border bg-card"
                      : "border-transparent bg-muted/40 text-muted-foreground line-through"
                }`}
              >
                {h}
              </button>
            );
          })}
        </div>
      </Bloque>

      <Bloque titulo="4. Tus datos">
        <form onSubmit={confirmar} className="space-y-3">
          <input
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            maxLength={80}
            placeholder="Nombre y apellido"
            className="w-full rounded-lg border border-input bg-secondary px-4 py-3 outline-none focus:border-primary"
          />
          <input
            value={telefono}
            onChange={(e) => setTelefono(e.target.value)}
            maxLength={20}
            inputMode="tel"
            placeholder="Celular (ej: 310 456 7821)"
            className="w-full rounded-lg border border-input bg-secondary px-4 py-3 outline-none focus:border-primary"
          />
          <p className="border-none bg-transparent px-2 py-1 text-center text-xs leading-relaxed text-muted-foreground shadow-none">
            El pago se realiza directamente en el establecimiento en efectivo o Nequi/Daviplata al
            finalizar el servicio.
          </p>
          {error && <p className="text-sm text-destructive">{error}</p>}
          <button
            type="submit"
            className="w-full rounded-xl bg-primary py-4 text-base font-bold text-primary-foreground shadow-gold"
          >
            ¡Listo! Agendar {nombreServicio(servicioId)} ahora
          </button>
        </form>
      </Bloque>

      <Bloque titulo="Lo que dicen nuestros clientes">
        <div className="grid gap-3 sm:grid-cols-3">
          {TESTIMONIOS.map((t) => (
            <figure key={t.nombre} className="card-surface p-4">
              <div className="flex gap-0.5 text-primary" aria-label="5 de 5 estrellas">
                {Array.from({ length: 5 }, (_, i) => (
                  <svg key={i} viewBox="0 0 20 20" fill="currentColor" className="h-4 w-4" aria-hidden="true">
                    <path d="M10 1.5l2.6 5.3 5.9.9-4.2 4.1 1 5.8L10 14.9l-5.3 2.7 1-5.8L1.5 7.7l5.9-.9L10 1.5z" />
                  </svg>
                ))}
              </div>
              <blockquote className="mt-2 text-sm text-foreground/90">"{t.comentario}"</blockquote>
              <figcaption className="mt-2 text-xs font-semibold text-muted-foreground">{t.nombre}</figcaption>
            </figure>
          ))}
        </div>
      </Bloque>

      <Bloque titulo="Preguntas frecuentes">
        <div className="space-y-3">
          {FAQS.map((f) => (
            <details key={f.pregunta} className="card-surface rounded-xl p-4 [&_summary::-webkit-details-marker]:hidden">
              <summary className="cursor-pointer list-none text-sm font-semibold">{f.pregunta}</summary>
              <p className="mt-2 text-sm text-muted-foreground">{f.respuesta}</p>
            </details>
          ))}
        </div>
      </Bloque>

      <footer className="mt-10 pb-2 text-center text-xs text-muted-foreground">
        © 2026 {empresa.nombre} - Todos los derechos reservados
      </footer>

      <a
        href={whatsappLink}
        target="_blank"
        rel="noopener noreferrer"
        className="fixed bottom-5 right-5 z-40 flex items-center gap-2 rounded-full bg-whatsapp py-3 pl-4 pr-5 text-sm font-semibold text-whatsapp-foreground shadow-lg transition hover:brightness-110"
      >
        <svg viewBox="0 0 24 24" fill="currentColor" className="h-5 w-5" aria-hidden="true">
          <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2 22l5.25-1.38a9.9 9.9 0 0 0 4.79 1.22h.01c5.46 0 9.9-4.45 9.9-9.91A9.85 9.85 0 0 0 12.04 2Zm5.8 14.05c-.24.68-1.4 1.3-1.93 1.35-.53.06-1.02.24-3.44-.72-2.92-1.15-4.76-4.17-4.9-4.37-.15-.2-1.17-1.55-1.17-2.96 0-1.4.73-2.09 1-2.38.26-.29.57-.36.76-.36.19 0 .38 0 .55.01.18.01.41-.07.64.49.24.56.8 1.95.87 2.09.07.14.12.31.02.5-.1.2-.15.32-.29.5-.15.17-.31.39-.44.52-.15.15-.3.31-.13.6.17.29.75 1.24 1.61 2.01 1.11.99 2.04 1.29 2.33 1.44.29.15.46.12.63-.07.17-.2.72-.84.92-1.13.19-.29.39-.24.65-.14.27.09 1.68.79 1.97.94.29.14.48.22.55.34.07.13.07.74-.17 1.42Z" />
        </svg>
        ¿Tienes dudas? Escríbenos
      </a>
    </main>
  );
}

function Bloque({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <section className="mt-6">
      <h3 className="mb-3 text-xl">{titulo}</h3>
      {children}
    </section>
  );
}
