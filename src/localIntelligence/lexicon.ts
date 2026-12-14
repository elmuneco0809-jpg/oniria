/**
 * ONIRIA LOCAL INTELLIGENCE — Spanish lexicons (offline, rule-based).
 *
 * Every entry is matched on accent-free lowercase text. These lists drive detection only:
 * nothing here invents content that is not written in the dream.
 */
import type { AnimalSpecies, EditableObjectKind, MemoryCategory } from '../types/oniria';

export interface LexiconHit {
  match: string;
  label: string;
}

/** Emotions explicitly named in the text → canonical label. */
export const EMOTION_LEXICON: Array<[RegExp, string]> = [
  [/\b(miedo|asustad[oa]s?|aterrad[oa]s?|terror|espanto|panico)\b/, 'miedo'],
  [/\b(angustia|angustiad[oa]|ansiedad|ansios[oa])\b/, 'angustia'],
  [/\b(triste(za)?|llor(e|aba|ando|o|ar)|deprimid[oa]|melancoli(a|co|ca))\b/, 'tristeza'],
  [/\b(feliz|felicidad|alegr(e|ia)|content[oa]|emocionad[oa])\b/, 'alegría'],
  [/\b(enojad[oa]|enojo|furi(a|os[oa])|coraje|rabia|molest[oa])\b/, 'enojo'],
  [/\b(sorpres(a|a)|sorprendid[oa]|asombr(o|ad[oa]))\b/, 'sorpresa'],
  [/\b(paz|tranquil(o|a|idad)|calma|seren(o|a|idad)|relajad[oa])\b/, 'calma'],
  [/\b(confundid[oa]|confusion|desconcertad[oa]|extran[oa]|rar[oa])\b/, 'extrañeza'],
  [/\b(nostalgi(a|co|ca)|extranaba|recuerdos de mi infancia)\b/, 'nostalgia'],
  [/\b(verguenza|avergonzad[oa]|pena)\b/, 'vergüenza'],
  [/\b(culpa|culpable)\b/, 'culpa'],
  [/\b(amor|enamorad[oa]|carino|ternura)\b/, 'cariño'],
  [/\b(soledad|sol[oa] y|abandonad[oa])\b/, 'soledad'],
  [/\b(curiosidad|curios[oa])\b/, 'curiosidad'],
  [/\b(cansad[oa]|cansancio|agotad[oa])\b/, 'cansancio'],
  [/\b(risa|me rei|reia|reimos|divertid[oa]|chistos[oa])\b/, 'diversión'],
];

/** Animals → canonical name and 3D species when available. */
export const ANIMAL_LEXICON: Array<{ re: RegExp; name: string; species?: AnimalSpecies }> = [
  { re: /\b(gat(o|a|os|as|ito|ita))\b/, name: 'gato', species: 'gato' },
  { re: /\b(perr(o|a|os|as|ito|ita)|cachorr(o|a))\b/, name: 'perro', species: 'perro' },
  { re: /\b(gallin(a|as)|gall(o|os)|pollit(o|os))\b/, name: 'gallina', species: 'gallina' },
  { re: /\b(lor(o|os)|perico|guacamaya)\b/, name: 'loro', species: 'loro' },
  { re: /\b(caball(o|os|a)|yegua|potro)\b/, name: 'caballo', species: 'caballo' },
  { re: /\b(vac(a|as)|tor(o|os)|becerr(o|a))\b/, name: 'vaca', species: 'vaca' },
  { re: /\b(pajar(o|os|ito|itos)|ave(s)?|paloma(s)?|colibri)\b/, name: 'pájaro', species: 'ave_pequena' },
  { re: /\b(serpiente(s)?|vibora(s)?|culebra(s)?)\b/, name: 'serpiente' },
  { re: /\b(arana(s)?)\b/, name: 'araña' },
  { re: /\b(pez|peces|pescado(s)?)\b/, name: 'pez' },
  { re: /\b(lobo(s)?)\b/, name: 'lobo' },
  { re: /\b(leon(es)?|leona)\b/, name: 'león' },
  { re: /\b(tigre(s)?)\b/, name: 'tigre' },
  { re: /\b(raton(es)?|rata(s)?)\b/, name: 'ratón' },
  { re: /\b(mariposa(s)?)\b/, name: 'mariposa' },
  { re: /\b(tiburon(es)?)\b/, name: 'tiburón' },
  { re: /\b(ballena(s)?)\b/, name: 'ballena' },
  { re: /\b(dinosaurio(s)?)\b/, name: 'dinosaurio' },
  { re: /\b(dragon(es)?)\b/, name: 'dragón' },
  { re: /\b(conejo(s)?)\b/, name: 'conejo' },
  { re: /\b(burro(s)?)\b/, name: 'burro' },
  { re: /\b(cerdo(s)?|puerco(s)?|marrano(s)?)\b/, name: 'cerdo' },
  { re: /\b(oso(s)?)\b/, name: 'oso' },
  { re: /\b(alacran(es)?)\b/, name: 'alacrán' },
];

/** People / roles (family and social) → canonical role. */
export const PERSON_LEXICON: Array<[RegExp, string]> = [
  [/\b(mi (mama|madre|jefa))\b/, 'mamá'],
  [/\b(mi (papa|padre|jefe))\b/, 'papá'],
  [/\b(mi herman[oa]|mis herman[oa]s)\b/, 'hermano/a'],
  [/\b(mi abuel[oa]|mis abuelos)\b/, 'abuelo/a'],
  [/\b(mi ti[oa]|mis tios)\b/, 'tío/a'],
  [/\b(mi prim[oa]|mis primos)\b/, 'primo/a'],
  [/\b(mi novi[oa]|mi pareja|mi espos[oa])\b/, 'pareja'],
  [/\b(mi hij[oa]|mis hijos)\b/, 'hijo/a'],
  [/\b(mi amig[oa]|mis amig[oa]s|un amig[oa]|una amiga)\b/, 'amistad'],
  [/\b(maestr[oa]|profesor(a)?|profe)\b/, 'docente'],
  [/\b(doctor(a)?|medic[oa]|enfermer[oa])\b/, 'personal médico'],
  [/\b(policia(s)?|soldado(s)?)\b/, 'autoridad'],
  [/\b(nin[oa]|nin[oa]s|bebe)\b/, 'niño/a'],
  [/\b(senor(a)?|viejit[oa]|anciano(a)?)\b/, 'persona mayor'],
  [/\b(desconocid[oa]|extran[oa]|alguien)\b/, 'persona desconocida'],
  [/\b(chef|cocinero(a)?|mesero(a)?)\b/, 'personal de restaurante'],
];

export interface PlaceEntry {
  re: RegExp;
  name: string;
  category: MemoryCategory;
  world: EditableObjectKind[];
  cartoonScene: 'restaurante' | 'habitacion' | 'sala' | 'cocina' | 'corredor' | 'patio' | 'calle' | 'naturaleza';
  interior: boolean;
}

export const PLACE_LEXICON: PlaceEntry[] = [
  { re: /\b(restaurante|fonda|taqueria|cafeteria|sushi)\b/, name: 'restaurante', category: 'ciudades', world: ['restaurante_interior', 'mostrador', 'banco_madera', 'mesa'], cartoonScene: 'restaurante', interior: true },
  { re: /\b(cocina)\b/, name: 'cocina', category: 'casas', world: ['cocina', 'mesa', 'electrodomestico'], cartoonScene: 'cocina', interior: true },
  { re: /\b(cuarto|recamara|habitacion|dormitorio)\b/, name: 'habitación', category: 'casas', world: ['habitacion', 'cama', 'ventana', 'lampara'], cartoonScene: 'habitacion', interior: true },
  { re: /\b(sala|comedor)\b/, name: 'sala', category: 'casas', world: ['habitacion', 'mueble', 'mesa', 'silla'], cartoonScene: 'sala', interior: true },
  { re: /\b(pasillo|corredor)\b/, name: 'pasillo', category: 'casas', world: ['corredor', 'puerta', 'lampara'], cartoonScene: 'corredor', interior: true },
  { re: /\b(patio|jardin)\b/, name: 'patio', category: 'casas', world: ['patio', 'arbusto', 'pasto', 'cerca'], cartoonScene: 'patio', interior: false },
  { re: /\b(casa|hogar|departamento|depa)\b/, name: 'casa', category: 'casas', world: ['casa_urbana', 'puerta', 'ventana'], cartoonScene: 'sala', interior: false },
  { re: /\b(rancho|pueblo|campo|granja)\b/, name: 'pueblo / rancho', category: 'casas', world: ['casa_rural', 'cerca', 'arbol_frondoso', 'pasto'], cartoonScene: 'patio', interior: false },
  { re: /\b(escuela|salon de clases|universidad|prepa|secundaria|primaria)\b/, name: 'escuela', category: 'ciudades', world: ['edificio_abandonado', 'mesa', 'silla', 'ventana'], cartoonScene: 'corredor', interior: true },
  { re: /\b(trabajo|oficina)\b/, name: 'trabajo', category: 'ciudades', world: ['casa_urbana', 'mesa', 'silla', 'lampara'], cartoonScene: 'sala', interior: true },
  { re: /\b(hospital|clinica)\b/, name: 'hospital', category: 'ciudades', world: ['corredor', 'cama', 'lampara', 'puerta'], cartoonScene: 'corredor', interior: true },
  { re: /\b(iglesia|templo|catedral)\b/, name: 'iglesia', category: 'ciudades', world: ['pabellon', 'arco', 'linterna'], cartoonScene: 'calle', interior: false },
  { re: /\b(calle|avenida|ciudad|centro|plaza|banqueta|esquina)\b/, name: 'calle / ciudad', category: 'ciudades', world: ['casa_urbana', 'arco', 'linterna', 'vehiculo'], cartoonScene: 'calle', interior: false },
  { re: /\b(edificio|torre)\b/, name: 'edificio', category: 'ciudades', world: ['edificio_abandonado', 'escalera', 'ventana'], cartoonScene: 'calle', interior: false },
  { re: /\b(playa|mar|oceano|olas)\b/, name: 'playa / mar', category: 'naturaleza', world: ['lago', 'arbusto', 'monolito'], cartoonScene: 'naturaleza', interior: false },
  { re: /\b(lago|laguna|presa)\b/, name: 'lago', category: 'naturaleza', world: ['lago', 'arbol', 'pasto'], cartoonScene: 'naturaleza', interior: false },
  { re: /\b(rio|arroyo)\b/, name: 'río', category: 'naturaleza', world: ['rio', 'arbol_frondoso', 'pasto'], cartoonScene: 'naturaleza', interior: false },
  { re: /\b(bosque|selva|arboles)\b/, name: 'bosque', category: 'naturaleza', world: ['arbol_frondoso', 'arbol', 'arbusto', 'pasto'], cartoonScene: 'naturaleza', interior: false },
  { re: /\b(montana|cerro|volcan|sierra)\b/, name: 'montaña', category: 'naturaleza', world: ['montana', 'arbol', 'pasto'], cartoonScene: 'naturaleza', interior: false },
  { re: /\b(desierto)\b/, name: 'desierto', category: 'naturaleza', world: ['monolito', 'arbusto'], cartoonScene: 'naturaleza', interior: false },
  { re: /\b(carretera|camino|autopista)\b/, name: 'carretera', category: 'ciudades', world: ['vehiculo', 'cerca', 'arbol'], cartoonScene: 'calle', interior: false },
  { re: /\b(tienda|mercado|tianguis|super(mercado)?)\b/, name: 'mercado / tienda', category: 'ciudades', world: ['mostrador', 'mesa', 'lampara'], cartoonScene: 'calle', interior: true },
];

/** Objects worth tracking → canonical name and 3D kind. */
export const OBJECT_LEXICON: Array<{ re: RegExp; name: string; world?: EditableObjectKind }> = [
  { re: /\b(puerta(s)?|porton)\b/, name: 'puerta', world: 'puerta' },
  { re: /\b(ventana(s)?)\b/, name: 'ventana', world: 'ventana' },
  { re: /\b(escalera(s)?)\b/, name: 'escalera', world: 'escalera' },
  { re: /\b(silla(s)?)\b/, name: 'silla', world: 'silla' },
  { re: /\b(mesa(s)?)\b/, name: 'mesa', world: 'mesa' },
  { re: /\b(cama(s)?)\b/, name: 'cama', world: 'cama' },
  { re: /\b(carro|coche|auto|camion|camioneta|bicicleta|moto|tren|avion|autobus|camion)\b/, name: 'vehículo', world: 'vehiculo' },
  { re: /\b(lampara|vela(s)?|linterna|foco)\b/, name: 'luz / lámpara', world: 'lampara' },
  { re: /\b(llave(s)?)\b/, name: 'llave' },
  { re: /\b(celular|telefono)\b/, name: 'teléfono' },
  { re: /\b(espejo(s)?)\b/, name: 'espejo' },
  { re: /\b(libro(s)?|cuaderno)\b/, name: 'libro' },
  { re: /\b(reloj)\b/, name: 'reloj' },
  { re: /\b(flor(es)?)\b/, name: 'flor' },
  { re: /\b(dinero|billete(s)?|moneda(s)?)\b/, name: 'dinero' },
  { re: /\b(arma|pistola|cuchillo)\b/, name: 'arma' },
  { re: /\b(comida|tacos|pan|sushi|pastel|frijoles|tortillas)\b/, name: 'comida' },
  { re: /\b(televisi(o|on)|tele|computadora|refri(gerador)?|estufa)\b/, name: 'aparato', world: 'electrodomestico' },
  { re: /\b(portal(es)?)\b/, name: 'portal', world: 'portal' },
  { re: /\b(arbol(es)?)\b/, name: 'árbol', world: 'arbol_frondoso' },
];

/** Dream phenomena (impossible events) → label + 3D phenomenon. */
export const PHENOMENA_LEXICON: Array<{ re: RegExp; label: string; physics?: string; special?: string }> = [
  { re: /\b(vola(ba|r|mos|ndo)|vole|flotaba|flotar|levite)\b/, label: 'volar / flotar', physics: 'floating', special: 'flotacion' },
  { re: /\b(se transform(o|aba)|se convirti(o|eron)|cambio de forma)\b/, label: 'transformación', special: 'cambio_apariencia' },
  { re: /\b(desaparec(io|ieron|ia)|se esfum(o|aron))\b/, label: 'desaparición', physics: 'phasingObjects', special: 'desaparecer' },
  { re: /\b(aparec(io|ieron|ia) de la nada|aparecio de repente)\b/, label: 'aparición repentina', special: 'aparecer' },
  { re: /\b(de repente (estaba|estabamos|aparec)|cambi(o|aba) el lugar|ya no estaba en)\b/, label: 'salto de escena', physics: 'portalsEnabled', special: 'transformacion_espacio' },
  { re: /\b(gigante(s)?|enorme(s)?|diminut[oa]s?|se hac(ia|io) (grande|pequen))\b/, label: 'cambios de escala', physics: 'scaleShifts' },
  { re: /\b(gravedad|caia lento|caer lentamente)\b/, label: 'gravedad alterada', physics: 'reducedGravity', special: 'gravedad_baja' },
  { re: /\b(luces? parpadea(ba|ban)|se apag(o|aron) las luces|oscurid(ad))\b/, label: 'luces inestables', physics: 'flickeringLights', special: 'cambio_luz' },
  { re: /\b(niebla|neblina|bruma)\b/, label: 'niebla', physics: 'localizedFog' },
  { re: /\b(no avanzaba|interminable|nunca terminaba|se alargaba)\b/, label: 'espacio que se alarga', physics: 'visualDistortion', special: 'transformacion_espacio' },
  { re: /\b(me desperte|desperte)\b/, label: 'despertar', special: 'despertar' },
  { re: /\b(muert[oa]s? (hablaba|estaba)|fantasma(s)?|espiritu(s)?)\b/, label: 'presencia sobrenatural' },
  { re: /\b(telepatia|leia mentes|sin hablar me entend)\b/, label: 'comunicación sin palabras' },
];

/** Category cues (dream type) on accent-free text. */
export const CATEGORY_CUES: Array<[RegExp, string]> = [
  [/\b(mama|papa|herman|abuel|tio|tia|prim|familia|hij[oa])\w*/, 'familiar'],
  [/\b(amig|fiesta|reunion|gente|novi[oa]|pareja)\w*/, 'social'],
  [/\b(escuela|maestr|clase|examen|trabajo|oficina|jefe)\w*/, 'escuela_trabajo'],
  [/\b(perro|gato|caballo|animal|pajaro|vaca|serpiente|leon|lobo)\w*/, 'animales'],
  [/\b(aventura|explor|viaje|escap|persecu|mision)\w*/, 'aventura'],
  [/\b(risa|chistos|gracioso|me rei|absurdo)\w*/, 'humor'],
  [/\b(infancia|cuando era nin|extranaba|nostalgi|antigua casa)\w*/, 'nostalgico'],
  [/\b(perturbador|inquietante|sangre|cadaver|grotesc)\w*/, 'perturbador'],
  [/\b(nave|robot|espacial|planeta|alien|futur|tecnologia)\w*/, 'ciencia_ficcion'],
  [/\b(magia|dragon|hada|bruj|hechiz|castillo|unicornio)\w*/, 'fantasia'],
  [/\b(volaba|flotaba|gigante|se transformo|imposible|sin sentido|surreal)\w*/, 'surrealista'],
  [/\b(desayun|comia|banaba|trabajaba|manejaba|compraba)\w*/, 'cotidiano'],
  [/\b(otra vez el mismo sueno|vuelvo a sonar|siempre sueno|de nuevo sone|recurrente)\w*/, 'recurrente'],
  [/\b(continuacion|seguia el sueno de ayer|continuaba)\w*/, 'continuo'],
];

/** Markers that usually open a new scene in Spanish dream reports. */
export const SCENE_JUMP_RE =
  /\b(de repente|de pronto|luego|despues|mas tarde|entonces|al final|en eso|en otra parte|cambio la escena|y ya estaba)\b/;

export const FALSE_AWAKENING_RE =
  /\b(me desperte|desperte)\b[^.]*\b(pero|y)\b[^.]*\b(segu[ií]a|todav[ií]a|aun)\b[^.]*\b(sonando|en el sueno)\b/;

/** Words frequently written without their accent in quick dream notes (safe, unambiguous fixes). */
export const ACCENT_FIXES: Record<string, string> = {
  sone: 'soñé',
  'soñe': 'soñé',
  sonaba: 'soñaba',
  sueno: 'sueño',
  suenos: 'sueños',
  desperte: 'desperté',
  tambien: 'también',
  despues: 'después',
  aqui: 'aquí',
  alli: 'allí',
  ahi: 'ahí',
  arbol: 'árbol',
  arboles: 'árboles',
  camion: 'camión',
  habitacion: 'habitación',
  cancion: 'canción',
  corazon: 'corazón',
  rapido: 'rápido',
  rapidamente: 'rápidamente',
  musica: 'música',
  telefono: 'teléfono',
  pajaro: 'pájaro',
  pajaros: 'pájaros',
  dia: 'día',
  dias: 'días',
  habia: 'había',
  tenia: 'tenía',
  queria: 'quería',
  podia: 'podía',
  sabia: 'sabía',
  sentia: 'sentía',
  decia: 'decía',
  veia: 'veía',
  corria: 'corría',
  extrano: 'extraño',
  extrana: 'extraña',
  nino: 'niño',
  nina: 'niña',
  ninos: 'niños',
  montana: 'montaña',
  manana: 'mañana',
  pequeno: 'pequeño',
  pequena: 'pequeña',
  senor: 'señor',
  senora: 'señora',
  jardin: 'jardín',
  ultimo: 'último',
  ultima: 'última',
  facil: 'fácil',
  dificil: 'difícil',
  avion: 'avión',
  leon: 'león',
  autobus: 'autobús',
  policia: 'policía',
  energia: 'energía',
  fantasia: 'fantasía',
  todavia: 'todavía',
  asi: 'así',
  tio: 'tío',
  tia: 'tía',
};

/**
 * Well-known place names whose accents are routinely dropped when typing on a phone.
 * Keys are folded (lowercase, no accents). Used both for accent correction and to classify
 * a capitalized name as a place instead of a person.
 */
export const KNOWN_PLACE_NAMES: Record<string, string> = {
  patzcuaro: 'Pátzcuaro',
  michoacan: 'Michoacán',
  morelia: 'Morelia',
  uruapan: 'Uruapan',
  zitacuaro: 'Zitácuaro',
  janitzio: 'Janitzio',
  tzintzuntzan: 'Tzintzuntzan',
  zamora: 'Zamora',
  mexico: 'México',
  queretaro: 'Querétaro',
  guanajuato: 'Guanajuato',
  jalisco: 'Jalisco',
  guadalajara: 'Guadalajara',
  monterrey: 'Monterrey',
  oaxaca: 'Oaxaca',
  cancun: 'Cancún',
  mazatlan: 'Mazatlán',
  acapulco: 'Acapulco',
  tijuana: 'Tijuana',
  puebla: 'Puebla',
  veracruz: 'Veracruz',
  yucatan: 'Yucatán',
  merida: 'Mérida',
  bogota: 'Bogotá',
  medellin: 'Medellín',
  cali: 'Cali',
  cartagena: 'Cartagena',
  argentina: 'Argentina',
  cordoba: 'Córdoba',
  rosario: 'Rosario',
  peru: 'Perú',
  panama: 'Panamá',
  espana: 'España',
  madrid: 'Madrid',
  paris: 'París',
  londres: 'Londres',
  japon: 'Japón',
  tokio: 'Tokio',
};

/** Common chat abbreviations expanded only in the corrected version (original is untouched). */
export const ABBREVIATION_FIXES: Record<string, string> = {
  q: 'que',
  xq: 'porque',
  pq: 'porque',
  tmb: 'también',
  tb: 'también',
  d: 'de',
  x: 'por',
  k: 'que',
  bn: 'bien',
  msj: 'mensaje',
};
