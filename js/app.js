'use strict';

const app = document.getElementById('app');
const volver = document.querySelector('.volver');
const contadorCopas = document.querySelector('.copas span');
let copas = Number(sessionStorage.getItem('copas')) || 0;   // ejercicios aprobados mientras la pestaña siga abierta
document.querySelector('.copas svg').innerHTML = IMG.copa;
contadorCopas.textContent = copas;
let redibujar = null;   // vuelve a dibujar las líneas de unir al cambiar el tamaño de la pantalla
let estado = null;      // estado del ejercicio en curso
const REPRODUCTOR = '<div class="reproductor"><button class="escuchar">▶ Escuchar</button><span class="luces"><i></i><i></i><i></i><i></i></span></div>';

window.addEventListener('resize', () => redibujar && redibujar());
window.addEventListener('hashchange', mostrarRuta);
document.querySelectorAll('.inicio, .volver').forEach(enlace => enlace.addEventListener('click', ev => {
  if (app.querySelector('.ejercicio')) { ev.preventDefault(); confirmarSalida(enlace.getAttribute('href')); }
}));
mostrarRuta();

// ---------- Menú ----------

// Rutas: #/curso/1/asignatura/101/tema/101001/ejercicio/1
function mostrarRuta() {
  redibujar = null;
  cerrarResultado();
  const p = location.hash.replace(/^#\/?/, '').split('/');
  const curso = CURSOS.find(c => String(c.id) === p[1]);
  const asignatura = curso && curso.asignaturas.find(a => String(a.id) === p[3]);
  const tema = asignatura && asignatura.temas.find(t => String(t.id) === p[5]);
  const ejercicios = (tema && EJERCICIOS[tema.id]) || [];
  const ejercicio = ejercicios[p[7] - 1];
  const base = tema && `#/curso/${curso.id}/asignatura/${asignatura.id}/tema/${tema.id}`;

  volver.hidden = !curso;
  volver.href = ejercicio ? base : tema ? `#/curso/${curso.id}/asignatura/${asignatura.id}` : asignatura ? `#/curso/${curso.id}` : '#/';

  if (ejercicio) return iniciarEjercicio(ejercicio, base, null);
  if (tema) {
    return menu(`${asignatura.nombre} · ${tema.nombre}`,
      ejercicios.map((e, i) => ({ texto: `${i + 1}. ${e.titulo}`, enlace: `${base}/ejercicio/${i + 1}` })), 'ejercicios');
  }
  if (asignatura) {
    return menu(`${curso.nombre} · ${asignatura.nombre}`,
      asignatura.temas.map(t => ({ texto: t.nombre, enlace: `#/curso/${curso.id}/asignatura/${asignatura.id}/tema/${t.id}` })));
  }
  if (curso) {
    return menu(curso.nombre, curso.asignaturas.map(a => ({ texto: a.nombre, enlace: `#/curso/${curso.id}/asignatura/${a.id}` })));
  }
  menu('Elige tu curso', CURSOS.map(c => ({ texto: c.nombre, enlace: `#/curso/${c.id}` })));
}

function menu(titulo, opciones, clase = '') {
  app.innerHTML = `<h2 class="titulo-menu">${titulo}</h2>` + (opciones.length
    ? `<nav class="menu ${clase}">${opciones.map(o => `<a class="boton-menu" href="${o.enlace}">${o.texto}</a>`).join('')}</nav>`
    : '<p class="aviso">Todavía no hay ejercicios</p>');
}

// ---------- Ejercicio ----------

// "anterior" son las respuestas del intento previo cuando se revisa el ejercicio
function iniciarEjercicio(ejercicio, volver, anterior) {
  estado = { ejercicio, volver, anterior, indice: 0, verHistoria: true, respuestas: [], actual: null };
  pintarPaso();
}

function pintarPaso() {
  redibujar = null;
  const { ejercicio, indice } = estado;
  const total = ejercicio.preguntas.length;

  if (indice === total) {
    app.innerHTML = `<section class="fin"><p class="pregunta">¡Has terminado el ejercicio!</p>
      <div class="botones"><button class="boton-secundario">Anterior</button><button class="boton-principal">Ver resultado</button></div></section>`;
    app.querySelector('.boton-secundario').onclick = retroceder;
    app.querySelector('.boton-principal').onclick = mostrarResultado;
    return;
  }

  const p = ejercicio.preguntas[indice];
  const esPrimero = indice === 0 && (!p.historia || estado.verHistoria);
  app.innerHTML = `<section class="ejercicio">
      <div class="barra"><span>${ejercicio.titulo}${estado.anterior ? ' · Revisión' : ''}</span><span>${indice + 1} / ${total}</span></div>
      <div class="zona"></div>
      <div class="acciones"><button class="boton-secundario"${esPrimero ? ' hidden' : ''}>Anterior</button><button class="boton-principal"></button></div>
    </section>`;
  const zona = app.querySelector('.zona');
  const boton = app.querySelector('.boton-principal');
  app.querySelector('.boton-secundario').onclick = retroceder;

  if (p.historia && estado.verHistoria) {
    zona.innerHTML = `<div class="historia">${p.historia.map(v => `<div class="vineta">${ESCENA[v]}</div>`).join('')}</div>`;
    boton.textContent = 'Continuar';
    boton.onclick = () => { estado.verHistoria = false; pintarPaso(); };
    return;
  }

  boton.textContent = indice === total - 1 ? 'Terminar' : 'Siguiente';
  boton.disabled = true;
  estado.actual = null;
  const listo = respuesta => { estado.actual = respuesta; boton.disabled = respuesta === null; };
  const previa = estado.anterior ? estado.anterior[indice] : undefined;
  const guardada = estado.respuestas[indice];   // respuesta dada antes de volver atrás
  if (ejercicio.tipo === 'unir') pintarUnir(zona, p, previa, guardada, listo);
  else if (ejercicio.tipo === 'colorear') pintarColorear(zona, p, previa, guardada, listo);
  else if (ejercicio.tipo === 'ordenar') pintarOrdenar(zona, p, previa, guardada, listo);
  else if (ejercicio.tipo === 'separar') pintarSeparar(zona, p, previa, guardada, listo);
  else if (ejercicio.tipo === 'etiquetar') pintarEtiquetar(zona, p, previa, guardada, listo);
  else pintarElegir(zona, p, previa, guardada, listo, ejercicio);

  boton.onclick = () => {
    estado.respuestas[indice] = estado.actual;
    estado.indice++;
    estado.verHistoria = true;
    pintarPaso();
  };
}

// Vuelve al paso anterior de la secuencia (de la pregunta a su historia, o a la pregunta anterior)
function retroceder() {
  const { ejercicio, indice } = estado;
  const enPregunta = indice < ejercicio.preguntas.length && !(ejercicio.preguntas[indice].historia && estado.verHistoria);
  if (enPregunta) estado.respuestas[indice] = estado.actual;
  if (enPregunta && ejercicio.preguntas[indice].historia) estado.verHistoria = true;
  else { estado.indice--; estado.verHistoria = false; }
  pintarPaso();
}

function esCorrecta(tipo, p, respuesta) {
  if (tipo === 'unir') return p.izquierda.every(e => respuesta[e.id] === e.pareja);
  if (tipo === 'colorear') return respuesta.every((marca, i) => marca === p.pulsos[i]);
  if (tipo === 'ordenar') return respuesta.every((s, h) => p.silabas[s] === p.solucion[h]);
  if (tipo === 'separar') return respuesta.join() === espaciosCorrectos(p).join();
  if (tipo === 'etiquetar') return respuesta.every((s, d) => p.palabras[s] === p.dibujos[d].texto);
  if (p.correctas) return respuesta.length === p.correctas.length && p.correctas.every(i => respuesta.includes(i));
  return respuesta === p.correcta;
}

// Pregunta de elegir: una o varias opciones, con imágenes, con texto (y un icono), con colores o con ritmos
function pintarElegir(zona, p, previa, guardada, listo, ejercicio) {
  const varias = Array.isArray(p.correctas);
  const esBuena = i => varias ? p.correctas.includes(i) : i === p.correcta;
  const marcada = (respuesta, i) => varias ? (respuesta || []).includes(i) : respuesta === i;
  const conImagen = Boolean(p.opciones[0].img);
  const conColor = Boolean(p.opciones[0].color);
  const conRitmo = Array.isArray(p.opciones[0]);
  const clases = (conImagen ? ' con-imagen' : '') + (ejercicio.apiladas ? ' apiladas' : '') + (ejercicio.cortas || conColor ? ' cortas' : '');
  zona.innerHTML = `<p class="pregunta">${p.pregunta}${ejercicio.hablar ? ' <button class="escuchar">▶ Escuchar</button>' : ''}</p>
    ${p.pulsos ? REPRODUCTOR : ''}
    ${p.img ? `<svg class="dibujo flexible" viewBox="0 0 100 100" aria-hidden="true">${IMG[p.img]}</svg>` : ''}
    ${p.escena ? `<div class="escena flexible">${ESCENA[p.escena]}</div>` : ''}
    ${p.frase ? `<p class="frase${conColor ? ' palabra' : ''}">${p.frase.replace('X', '<span class="hueco"></span>')}</p>` : ''}
    <div class="opciones${clases}">${p.opciones.map((o, i) => {
      const marca = marcada(previa, i) ? (esBuena(i) ? ' acierto' : ' fallo') : '';
      const contenido = conImagen ? `<svg viewBox="0 0 100 100" role="img" aria-label="${o.texto}">${IMG[o.img]}</svg>`
        : conColor ? `<svg viewBox="0 0 100 100" role="img" aria-label="${o.texto}">${cubeta(o.color)}</svg>`
        : o.icono ? `<span>${o.texto}</span><svg class="icono" viewBox="0 0 100 100" aria-hidden="true">${IMG[o.icono]}</svg>`
        : conRitmo ? `<span class="ritmo">${o.map(s => `<svg viewBox="0 0 100 100" aria-hidden="true">${IMG[s ? 'negra' : 'silencioNegra']}</svg>`).join('')}</span>`
        : o;
      return `<button class="opcion${o.icono ? ' con-icono' : ''}${marca}" data-i="${i}">${contenido}</button>`;
    }).join('')}</div>`;
  zona.classList.toggle('dibujo-y-apiladas', Boolean(p.img && ejercicio.apiladas));
  if (p.pulsos) activarReproductor(zona, p);
  if (ejercicio.hablar) zona.querySelector('.escuchar').onclick = () => hablar(p.pregunta);

  const hueco = zona.querySelector('.hueco');
  const palabra = zona.querySelector('.palabra');
  const botones = zona.querySelectorAll('.opcion');
  botones.forEach(b => b.onclick = ev => {
    const o = p.opciones[b.dataset.i];
    if (varias) b.classList.toggle('elegida');
    else botones.forEach(x => x.classList.toggle('elegida', x === b));
    if (hueco) hueco.textContent = o;
    if (palabra) palabra.style.color = o.color;
    if (ejercicio.hablar && ev.isTrusted) hablar(o.texto);   // solo al pulsar, no al recuperar la respuesta
    const elegidas = [...botones].filter(x => x.classList.contains('elegida')).map(x => Number(x.dataset.i));
    listo(varias ? (elegidas.length ? elegidas : null) : Number(b.dataset.i));
  });
  // Al revisar colorear se mantiene el color elegido en el intento anterior, con el contorno verde o rojo
  if (palabra && previa != null) palabra.classList.add(previa === p.correcta ? 'acierto' : 'fallo');
  const inicial = guardada != null ? guardada : (palabra ? previa : null);
  if (varias && guardada) guardada.forEach(i => botones[i].click());
  else if (!varias && inicial != null) botones[inicial].click();
}

// Pregunta de etiquetar: se arrastran las palabras del carrusel debajo de cada dibujo.
// También se puede tocar una palabra y después el dibujo; tocando una palabra colocada vuelve al carrusel.
// Con "escena" los dibujos son cajas a los lados de la escena, unidas con una línea al punto (x, y) de la escena.
function pintarEtiquetar(zona, p, previa, guardada, listo) {
  // puestas[d] es la palabra colocada bajo el dibujo d (o null); al revisar se parte del intento anterior
  const puestas = [...(guardada || previa || p.dibujos.map(() => null))];
  let tocada = null;   // palabra del carrusel tocada, pendiente de colocar
  zona.innerHTML = `<p class="pregunta">${p.pregunta}</p><div class="${p.escena ? 'panel-escena' : 'panel-dibujos'}"></div><div class="carrusel"></div>`;
  const panel = zona.querySelector('.panel-escena, .panel-dibujos');
  const carrusel = zona.querySelector('.carrusel');
  const ficha = (s, clase = '') => `<span class="ficha${clase}" data-s="${s}">${p.palabras[s]}</span>`;

  function pintar() {
    const tarjetas = p.dibujos.map((d, i) => {
      const marca = previa ? (p.palabras[previa[i]] === d.texto ? ' acierto' : ' fallo') : '';
      return `<div class="tarjeta${marca}" data-d="${i}">${d.img ? `<svg viewBox="0 0 100 100" aria-hidden="true">${IMG[d.img]}</svg>` : ''}
        <div class="etiqueta">${puestas[i] === null ? '' : ficha(puestas[i])}</div></div>`;
    });
    const mitad = p.dibujos.length / 2;
    panel.innerHTML = p.escena
      ? tarjetas.slice(0, mitad).join('') + `<div class="escena">${ESCENA[p.escena]}</div>` + tarjetas.slice(mitad).join('') + '<svg class="lineas"></svg>'
      : tarjetas.join('');
    if (p.escena) trazarLineas();
    carrusel.innerHTML = p.palabras.map((_, s) => puestas.includes(s) ? '' : ficha(s, s === tocada ? ' elegida' : '')).join('');
    listo(puestas.includes(null) ? null : [...puestas]);
  }
  // Cada línea va desde el punto de la caja más cercano hasta su punto de la escena
  function trazarLineas() {
    const escena = panel.querySelector('.escena svg');
    const matriz = escena.getScreenCTM();
    const c = panel.getBoundingClientRect();
    panel.querySelector('.lineas').innerHTML = [...panel.querySelectorAll('.tarjeta')].map(t => {
      const d = p.dibujos[t.dataset.d];
      const punto = escena.createSVGPoint();
      punto.x = d.x;
      punto.y = d.y;
      const a = punto.matrixTransform(matriz);
      const r = t.getBoundingClientRect();
      const bx = Math.min(Math.max(a.x, r.left), r.right), by = Math.min(Math.max(a.y, r.top), r.bottom);
      return `<line class="guia" x1="${bx - c.left}" y1="${by - c.top}" x2="${a.x - c.left}" y2="${a.y - c.top}"/><circle cx="${a.x - c.left}" cy="${a.y - c.top}" r="4"/>`;
    }).join('');
  }
  if (p.escena) redibujar = trazarLineas;
  // Si el dibujo ya tiene palabra, esta pasa al sitio de la que llega (o vuelve al carrusel)
  const colocar = (s, d) => { const antes = puestas.indexOf(s); if (antes >= 0) puestas[antes] = puestas[d]; puestas[d] = s; };
  const quitar = s => { const d = puestas.indexOf(s); if (d >= 0) puestas[d] = null; };

  zona.onpointerdown = ev => {
    const el = ev.target.closest('.ficha');
    const tarjeta = ev.target.closest('.tarjeta');
    if (!el) {
      if (tarjeta && tocada !== null) { colocar(tocada, Number(tarjeta.dataset.d)); tocada = null; pintar(); }
      return;
    }
    ev.preventDefault();
    const s = Number(el.dataset.s);
    arrastrar(ev, el, () => {
      if (tarjeta) quitar(s);
      else tocada = tocada === s ? null : s;
      pintar();
    }, destino => {
      const t = destino && destino.closest('.tarjeta');
      if (t) colocar(s, Number(t.dataset.d));
      else if (tarjeta && destino && destino.closest('.carrusel')) quitar(s);
      tocada = null;
      pintar();
    });
  };
  pintar();
}

// Pregunta de escuchar y colorear: cuadrado verde es sonido y cuadrado hueco es silencio
function pintarColorear(zona, p, previa, guardada, listo) {
  // Al revisar se parte de lo que se eligió en el intento anterior
  const marcas = [...(guardada || previa || p.pulsos.map(() => 0))];
  zona.innerHTML = `<p class="pregunta">${p.pregunta}</p>${REPRODUCTOR}
    <div class="cuadrados">${p.pulsos.map((pulso, i) => {
      const marca = previa ? (previa[i] === pulso ? ' acierto' : ' fallo') : '';
      return `<button class="cuadrado${marca}" aria-label="Pulso ${i + 1}"></button>`;
    }).join('')}</div>`;
  activarReproductor(zona, p);

  const cuadrados = zona.querySelectorAll('.cuadrado');
  const pintar = () => {
    cuadrados.forEach((c, i) => c.classList.toggle('sonido', marcas[i] === 1));
    listo([...marcas]);
  };
  cuadrados.forEach((c, i) => c.onclick = () => { marcas[i] = 1 - marcas[i]; pintar(); });
  pintar();
}

// Pregunta de unir con líneas: se pulsa un elemento y después su pareja, o se arrastra de uno a otro
function pintarUnir(zona, p, previa, guardada, listo) {
  const tarjeta = (e, lado) => {
    const punto = '<i class="punto"></i>';
    const cuerpo = (e.img ? `<svg viewBox="0 0 100 100" aria-hidden="true">${IMG[e.img]}</svg>` : '') + (e.texto ? `<span>${e.texto}</span>` : '');
    return `<button class="elemento" data-lado="${lado}" data-id="${e.id}">${lado === 'izq' ? cuerpo + punto : punto + cuerpo}</button>`;
  };
  zona.innerHTML = `<p class="pregunta">${p.pregunta}</p>
    <div class="unir" style="--filas: ${p.izquierda.length}">
      <div class="columna">${p.izquierda.map(e => tarjeta(e, 'izq')).join('')}</div>
      <div class="columna">${p.derecha.map(e => tarjeta(e, 'der')).join('')}</div>
      <svg class="lineas"></svg>
    </div>`;

  const caja = zona.querySelector('.unir');
  const lienzo = zona.querySelector('.lineas');
  const elemento = (lado, id) => caja.querySelector(`[data-lado="${lado}"][data-id="${id}"]`);
  const conexiones = { ...guardada };   // id izquierda → id derecha
  let origen = null;       // elemento pulsado pendiente de unir
  let puntero = null;      // posición del dedo mientras se arrastra

  const posicion = (x, y) => { const c = caja.getBoundingClientRect(); return [x - c.left, y - c.top]; };
  const centro = el => { const r = el.querySelector('.punto').getBoundingClientRect(); return posicion(r.left + r.width / 2, r.top + r.height / 2); };
  const linea = ([x1, y1], [x2, y2], clase) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="${clase}"/>`;

  function dibujar() {
    let s = '';
    if (previa) {
      for (const e of p.izquierda) {
        s += linea(centro(elemento('izq', e.id)), centro(elemento('der', previa[e.id])), previa[e.id] === e.pareja ? 'acierto' : 'fallo');
      }
    }
    for (const iz in conexiones) s += linea(centro(elemento('izq', iz)), centro(elemento('der', conexiones[iz])), 'nueva');
    if (origen && puntero) s += linea(centro(origen), puntero, 'nueva');
    lienzo.innerHTML = s;
    caja.querySelectorAll('.elemento').forEach(el => el.classList.toggle('elegida', el === origen));
  }

  function unir(a, b) {
    const iz = a.dataset.lado === 'izq' ? a : b;
    const de = iz === a ? b : a;
    for (const k in conexiones) if (conexiones[k] === de.dataset.id) delete conexiones[k];
    conexiones[iz.dataset.id] = de.dataset.id;
    listo(Object.keys(conexiones).length === p.izquierda.length ? { ...conexiones } : null);
  }

  caja.addEventListener('pointerdown', ev => {
    const el = ev.target.closest('.elemento');
    if (!el) return;
    ev.preventDefault();
    if (origen && origen.dataset.lado !== el.dataset.lado) { unir(origen, el); origen = null; }
    else origen = el;
    puntero = null;
    dibujar();
  });
  caja.addEventListener('pointermove', ev => {
    if (!origen || !ev.buttons) return;
    puntero = posicion(ev.clientX, ev.clientY);
    dibujar();
  });
  caja.addEventListener('pointerup', ev => {
    if (origen && puntero) {
      const destino = document.elementFromPoint(ev.clientX, ev.clientY);
      const el = destino && destino.closest('.elemento');
      if (el && el.dataset.lado !== origen.dataset.lado) { unir(origen, el); origen = null; }
    }
    puntero = null;
    dibujar();
  });

  redibujar = dibujar;
  dibujar();
  if (guardada) listo(guardada);
}

// Arrastre con el dedo o el ratón: si apenas se mueve cuenta como toque.
// Mientras se arrastra, una copia del elemento sigue al dedo.
function arrastrar(ev, el, alTocar, alSoltar) {
  const x0 = ev.clientX, y0 = ev.clientY;
  let copia = null;
  const mover = e => {
    if (!copia) {
      if (Math.hypot(e.clientX - x0, e.clientY - y0) < 8) return;
      copia = el.cloneNode(true);
      copia.classList.add('copia-arrastre');
      document.body.append(copia);
      el.classList.add('arrastrada');
    }
    copia.style.left = e.clientX + 'px';
    copia.style.top = e.clientY + 'px';
  };
  const soltar = e => {
    removeEventListener('pointermove', mover);
    removeEventListener('pointerup', soltar);
    removeEventListener('pointercancel', soltar);
    if (!copia) return e.type === 'pointerup' && alTocar();
    copia.remove();
    el.classList.remove('arrastrada');
    alSoltar(document.elementFromPoint(e.clientX, e.clientY), e.clientX, e.clientY);
  };
  addEventListener('pointermove', mover);
  addEventListener('pointerup', soltar);
  addEventListener('pointercancel', soltar);
}

// Pregunta de ordenar: las sílabas se arrastran (o se tocan) para ponerlas en las casillas
function pintarOrdenar(zona, p, previa, guardada, listo) {
  // huecos[h] es la sílaba colocada en la casilla h (o null); al revisar se parte del intento anterior
  const huecos = [...(guardada || previa || p.solucion.map(() => null))];
  zona.innerHTML = `<p class="pregunta">${p.pregunta}</p>
    ${p.img ? `<svg class="dibujo" viewBox="0 0 100 100" aria-hidden="true">${IMG[p.img]}</svg>` : ''}
    <div class="casillas"></div><div class="bandeja"></div>`;
  const casillas = zona.querySelector('.casillas');
  const bandeja = zona.querySelector('.bandeja');
  const ficha = (s, clase = '') => `<span class="ficha${clase}" data-s="${s}">${p.silabas[s]}</span>`;

  function pintar() {
    casillas.innerHTML = huecos.map((s, h) => {
      const marca = previa ? (p.silabas[previa[h]] === p.solucion[h] ? ' acierto' : ' fallo') : '';
      return `<div class="casilla${marca}" data-h="${h}">${s === null ? '' : ficha(s)}</div>`;
    }).join('');
    // Las sílabas colocadas dejan su sitio vacío en la bandeja para que no se muevan las demás
    bandeja.innerHTML = p.silabas.map((_, s) => ficha(s, huecos.includes(s) ? ' usada' : '')).join('');
    listo(huecos.includes(null) ? null : [...huecos]);
  }
  // Si la casilla está ocupada, su sílaba pasa al sitio de la que llega (o vuelve a la bandeja)
  const colocar = (s, h) => { const antes = huecos.indexOf(s); if (antes >= 0) huecos[antes] = huecos[h]; huecos[h] = s; };
  const quitar = s => { const h = huecos.indexOf(s); if (h >= 0) huecos[h] = null; };

  zona.onpointerdown = ev => {
    const el = ev.target.closest('.ficha:not(.usada)');
    if (!el) return;
    ev.preventDefault();
    const s = Number(el.dataset.s);
    const enCasilla = Boolean(el.closest('.casilla'));
    arrastrar(ev, el, () => {
      if (enCasilla) quitar(s);
      else if (huecos.includes(null)) colocar(s, huecos.indexOf(null));
      pintar();
    }, destino => {
      const casilla = destino && destino.closest('.casilla');
      if (casilla) colocar(s, Number(casilla.dataset.h));
      else if (enCasilla && destino && destino.closest('.bandeja')) quitar(s);
      pintar();
    });
  };
  pintar();
}

// Posiciones de los espacios de la solución: el espacio g va detrás de la letra g de la frase
function espaciosCorrectos(p) {
  const espacios = [];
  let letra = -1;
  for (const c of p.solucion) c === '-' ? espacios.push(letra) : letra++;
  return espacios;
}

// Pregunta de separar palabras: se arrastran los espacios entre las letras.
// También se puede tocar entre dos letras para poner o quitar un espacio.
function pintarSeparar(zona, p, previa, guardada, listo) {
  const letras = [...p.frase];
  const correctos = espaciosCorrectos(p);
  // Al revisar se dejan los espacios bien puestos en el intento anterior y los mal puestos vuelven a la bandeja
  const espacios = [...(guardada || (previa || []).filter(g => correctos.includes(g)))];
  zona.innerHTML = `<p class="pregunta">${p.pregunta}</p><div class="letras"></div><div class="bandeja"></div>`;
  const fila = zona.querySelector('.letras');
  const bandeja = zona.querySelector('.bandeja');

  function pintar() {
    espacios.sort((a, b) => a - b);
    fila.innerHTML = letras.map((l, g) => {
      if (g === letras.length - 1) return `<span class="letra">${l}</span>`;
      const marca = previa && previa.includes(g) ? (correctos.includes(g) ? ' acierto' : ' fallo') : '';
      return `<span class="letra">${l}</span><span class="separacion${marca}" data-g="${g}">${espacios.includes(g) ? `<span class="espacio" data-g="${g}"></span>` : ''}</span>`;
    }).join('');
    bandeja.innerHTML = '<span class="espacio"></span>'.repeat(correctos.length - espacios.length);
    listo(espacios.length === correctos.length ? [...espacios] : null);
  }
  // Separación más cercana al dedo, si está a menos de la altura de una letra
  function cercana(x, y) {
    let mejor = null, distancia = Infinity;
    fila.querySelectorAll('.separacion').forEach(el => {
      const r = el.getBoundingClientRect();
      const d = Math.hypot(x - (r.left + r.width / 2), y - (r.top + r.height / 2));
      if (d < distancia) { distancia = d; mejor = Number(el.dataset.g); }
    });
    return distancia < fila.querySelector('.letra').offsetHeight ? mejor : null;
  }
  const poner = g => { if (g !== null && !espacios.includes(g) && espacios.length < correctos.length) espacios.push(g); };
  const quitar = g => espacios.splice(espacios.indexOf(g), 1);

  zona.onpointerdown = ev => {
    const espacio = ev.target.closest('.espacio');
    if (espacio) {
      ev.preventDefault();
      const g = espacio.dataset.g === undefined ? null : Number(espacio.dataset.g);   // null si viene de la bandeja
      return arrastrar(ev, espacio, () => { if (g !== null) { quitar(g); pintar(); } }, (destino, x, y) => {
        const nueva = cercana(x, y);
        const libre = nueva !== null && !espacios.includes(nueva);
        if (g !== null && (libre || (destino && destino.closest('.bandeja')))) quitar(g);
        if (libre) poner(nueva);
        pintar();
      });
    }
    if (!ev.target.closest('.letras')) return;
    ev.preventDefault();
    const g = cercana(ev.clientX, ev.clientY);
    if (g === null) return;
    espacios.includes(g) ? quitar(g) : poner(g);
    pintar();
  };
  pintar();
}

// ---------- Sonido sintetizado ----------

const PASO_PULSO = 0.7;   // segundos entre pulsos
let audio = null;

// Las luces se encienden en cada pulso (también en los silencios) para poder seguir el ritmo
function activarReproductor(zona, p) {
  const boton = zona.querySelector('.escuchar');
  const luces = zona.querySelectorAll('.luces i');
  boton.onclick = () => {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    audio.resume();
    const inicio = audio.currentTime + 0.15;
    boton.disabled = true;
    p.pulsos.forEach((pulso, i) => {
      if (pulso) (p.sonido === 'palmada' ? palmada : claqueta)(inicio + i * PASO_PULSO);
      setTimeout(() => luces.forEach((l, j) => l.classList.toggle('activa', j === i)), (0.15 + i * PASO_PULSO) * 1000);
    });
    setTimeout(() => { luces.forEach(l => l.classList.remove('activa')); boton.disabled = false; }, (0.15 + p.pulsos.length * PASO_PULSO) * 1000);
  };
}

// Palmada: ruido corto filtrado que se apaga muy rápido
function palmada(t) {
  const muestras = Math.floor(audio.sampleRate * 0.2);
  const buffer = audio.createBuffer(1, muestras, audio.sampleRate);
  const datos = buffer.getChannelData(0);
  for (let i = 0; i < muestras; i++) datos[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / muestras, 8);
  const fuente = audio.createBufferSource();
  const filtro = audio.createBiquadFilter();
  filtro.type = 'bandpass';
  filtro.frequency.value = 1500;
  filtro.Q.value = 0.7;
  fuente.buffer = buffer;
  fuente.connect(filtro).connect(audio.destination);
  fuente.start(t);
}

// Voz sintetizada del navegador en inglés
function hablar(texto) {
  if (!window.speechSynthesis) return;
  speechSynthesis.cancel();
  const frase = new SpeechSynthesisUtterance(texto);
  frase.lang = 'en-GB';
  frase.rate = 0.85;
  speechSynthesis.speak(frase);
}

// Claqueta: golpe seco de madera
function claqueta(t) {
  const oscilador = audio.createOscillator();
  const volumen = audio.createGain();
  oscilador.type = 'triangle';
  oscilador.frequency.setValueAtTime(1300, t);
  oscilador.frequency.exponentialRampToValueAtTime(800, t + 0.05);
  volumen.gain.setValueAtTime(0.9, t);
  volumen.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
  oscilador.connect(volumen).connect(audio.destination);
  oscilador.start(t);
  oscilador.stop(t + 0.1);
}

// ---------- Resultado ----------

const FUEGOS = '<div class="fuegos">' + [[12, 18, '#ff5252', 0], [86, 14, '#ffd23f', .5], [18, 78, '#40c4ff', .9], [84, 76, '#69f0ae', .3], [50, 8, '#ff80ab', 1.2]]
  .map(([x, y, color, retardo]) => `<svg viewBox="-50 -50 100 100" style="left:${x}%;top:${y}%;animation-delay:${retardo}s">` +
    Array.from({ length: 12 }, (_, i) => `<line x1="0" y1="-16" x2="0" y2="-44" stroke="${color}" stroke-width="6" stroke-linecap="round" transform="rotate(${i * 30})"/>`).join('') +
    '</svg>').join('') + '</div>';

function mostrarResultado() {
  const { ejercicio, respuestas, volver } = estado;
  const total = ejercicio.preguntas.length;
  const puntos = ejercicio.preguntas.filter((p, i) => esCorrecta(ejercicio.tipo, p, respuestas[i])).length;
  const nivel = puntos === total ? 'perfecto' : puntos >= total / 2 ? 'aprobado' : 'mejorar';
  const mensaje = { perfecto: '¡PERFECTO!', aprobado: '¡APROBADO!', mejorar: '¡Puedes hacerlo mejor!' }[nivel];
  if (nivel !== 'mejorar') {
    copas++;
    sessionStorage.setItem('copas', copas);
    contadorCopas.textContent = copas;
  }

  const fondo = document.createElement('div');
  fondo.className = 'fondo-resultado';
  fondo.innerHTML = `${nivel === 'perfecto' ? FUEGOS : ''}
    <div class="resultado ${nivel}" role="dialog" aria-modal="true" aria-label="Resultado">
      <svg class="icono-resultado" viewBox="0 0 100 100" aria-hidden="true">${nivel === 'mejorar' ? IMG.exclamacion : IMG.copa}</svg>
      <p class="mensaje">${mensaje}</p>
      <p class="puntos">${puntos} de ${total}</p>
      <div class="botones"><button class="boton-principal revisar">Revisar</button><a class="boton-secundario" href="${volver}">Salir</a></div>
    </div>`;
  document.body.append(fondo);
  fondo.querySelector('.revisar').onclick = () => { cerrarResultado(); iniciarEjercicio(ejercicio, volver, respuestas); };
}

function confirmarSalida(destino) {
  const fondo = document.createElement('div');
  fondo.className = 'fondo-resultado';
  fondo.innerHTML = `<div class="resultado confirmacion" role="dialog" aria-modal="true" aria-label="Salir del ejercicio">
      <p class="mensaje">¿Seguro que quieres salir del ejercicio?</p>
      <div class="botones"><button class="boton-principal">Seguir</button><a class="boton-secundario" href="${destino}">Salir</a></div>
    </div>`;
  document.body.append(fondo);
  fondo.querySelector('button').onclick = cerrarResultado;
}

function cerrarResultado() {
  const fondo = document.querySelector('.fondo-resultado');
  if (fondo) fondo.remove();
}
