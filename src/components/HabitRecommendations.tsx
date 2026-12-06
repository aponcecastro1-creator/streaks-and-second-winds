import { BookOpen, CheckCheck, Clock3, Link2, Sparkles, ExternalLink } from "lucide-react";

const recommendations = [
  {
    icon: Link2, label: "Hazlo obvio", title: "Dale una señal concreta",
    text: "Une la acción a algo que ya haces y repítela en el mismo contexto. Deja lo necesario a la vista para depender menos de la memoria.",
    example: "Después de desayunar, leeré una página en el sillón.",
  },
  {
    icon: Clock3, label: "Hazlo sencillo", title: "Empieza con dos minutos",
    text: "Reduce la fricción: prepara el material y elige una versión tan pequeña que puedas empezar incluso en un día complicado. Amplíala poco a poco.",
    example: "Me pondré los tenis y caminaré dos minutos.",
  },
  {
    icon: Sparkles, label: "Hazlo atractivo", title: "Vincúlalo con algo que disfrutes",
    text: "Combina la acción con una actividad agradable y compatible. Piensa también en la identidad que quieres practicar, no solo en un resultado lejano.",
    example: "Escucharé mi podcast favorito mientras camino.",
  },
  {
    icon: CheckCheck, label: "Hazlo satisfactorio", title: "Reconoce cada repetición",
    text: "Registra lo que hiciste y celebra un avance pequeño. Si pierdes un día, retoma en la siguiente oportunidad: una falta no borra lo aprendido.",
    example: "Después de practicar, marcaré mi día en Balance.",
  },
];

export function HabitRecommendations() {
  return (
    <section className="border-t bg-background/70" aria-labelledby="habit-advice-title">
      <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-20">
        <div className="max-w-2xl">
          <p className="flex items-center gap-2 font-mono text-xs uppercase tracking-widest text-progress"><BookOpen className="size-4" /> Pequeñas acciones, todos los días</p>
          <h2 id="habit-advice-title" className="mt-4 text-3xl font-bold sm:text-4xl">Cómo forjar hábitos que duren</h2>
          <p className="mt-4 text-muted-foreground">No necesitas hacerlo perfecto. Necesitas una acción repetible, una señal clara y un entorno que te lo facilite.</p>
        </div>
        <div className="mt-10 grid gap-x-10 gap-y-8 md:grid-cols-2">
          {recommendations.map(({ icon: Icon, label, title, text, example }, index) => (
            <article key={label} className="min-w-0 border-t border-border pt-6">
              <div className="flex items-center gap-3 text-progress"><Icon className="size-5 shrink-0" /><p className="font-mono text-xs uppercase tracking-widest">0{index + 1} / {label}</p></div>
              <h3 className="mt-3 text-xl font-semibold">{title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{text}</p>
              <p className="mt-4 border-l-2 border-progress/50 pl-4 text-sm leading-relaxed">«{example}»</p>
            </article>
          ))}
        </div>
        <div className="mt-10 border-t pt-6 text-sm text-muted-foreground">
          <p className="max-w-3xl"><strong className="text-foreground">Tu ritmo no es una fecha límite.</strong> Los 66 días son una referencia, no una garantía: el tiempo para automatizar una conducta varía según la persona y el hábito. El balance de la app es una herramienta de seguimiento, no una medida científica de aprendizaje.</p>
          <p className="mt-3 max-w-3xl text-xs leading-relaxed">Las cuatro leyes y la regla de los dos minutos son propuestas prácticas de James Clear en <em>Hábitos Atómicos</em>. La investigación de Lally y colaboradores respalda la repetición en un contexto estable; no garantiza la misma efectividad para todas las personas.</p>
          <div className="mt-4 flex flex-wrap gap-x-6 gap-y-3">
            <a className="inline-flex items-center gap-1.5 underline underline-offset-4 hover:text-foreground" href="https://jamesclear.com/atomic-habits" target="_blank" rel="noopener noreferrer">Hábitos Atómicos · James Clear <ExternalLink className="size-3.5" /></a>
            <a className="inline-flex items-center gap-1.5 underline underline-offset-4 hover:text-foreground" href="https://onlinelibrary.wiley.com/doi/10.1002/ejsp.674" target="_blank" rel="noopener noreferrer">Estudio de Lally et al. (2010) <ExternalLink className="size-3.5" /></a>
          </div>
        </div>
      </div>
    </section>
  );
}