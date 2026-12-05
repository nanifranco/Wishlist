// ✦ Tu lista. Edita aquí y la página se actualiza sola.
//
// Campos:
//   nombre     → lo que quieres (obligatorio)
//   categoria  → texto libre; cada categoría distinta se vuelve un filtro
//   precio     → número en MXN (o null si varía / no sabes)
//   ganas      → 3 = lo que más quiero · 2 = me encantaría · 1 = estaría lindo
//   link       → dónde se compra (o null)
//   imagen     → URL de una foto (o null y se usa el emoji)
//   emoji      → se muestra si no hay imagen
//   notas      → talla, color, modelo, "cualquiera de estos sirve", etc.
//   loTengo    → true cuando ya te lo regalaron
//
// Los filtros de precio están en app.js (RANGOS) por si quieres cambiar los cortes.
// Los de abajo son ejemplos: bórralos y pon los tuyos.

window.WISHLIST = [
  {
    nombre: "Ejemplo: audífonos inalámbricos",
    categoria: "Tecnología",
    precio: 2500,
    ganas: 3,
    link: null,
    imagen: null,
    emoji: "🎧",
    notas: "En negro o blanco, cualquiera.",
    loTengo: false,
  },
  {
    nombre: "Ejemplo: libro de dirección de arte",
    categoria: "Libros",
    precio: 650,
    ganas: 2,
    link: null,
    imagen: null,
    emoji: "📖",
    notas: "",
    loTengo: false,
  },
  {
    nombre: "Ejemplo: perfume",
    categoria: "Belleza",
    precio: 1800,
    ganas: 3,
    link: null,
    imagen: null,
    emoji: "🌹",
    notas: "Presentación de 50 ml está perfecta.",
    loTengo: false,
  },
  {
    nombre: "Ejemplo: suéter tejido",
    categoria: "Ropa",
    precio: 900,
    ganas: 2,
    link: null,
    imagen: null,
    emoji: "🧶",
    notas: "Talla M, tonos neutros o vino.",
    loTengo: false,
  },
  {
    nombre: "Ejemplo: vela aromática",
    categoria: "Casa",
    precio: 350,
    ganas: 1,
    link: null,
    imagen: null,
    emoji: "🕯️",
    notas: "",
    loTengo: false,
  },
  {
    nombre: "Ejemplo: taza bonita",
    categoria: "Casa",
    precio: 250,
    ganas: 1,
    link: null,
    imagen: null,
    emoji: "☕",
    notas: "",
    loTengo: true,
  },
  {
    nombre: "Ejemplo: experiencia (cena, teatro, concierto)",
    categoria: "Experiencias",
    precio: null,
    ganas: 3,
    link: null,
    imagen: null,
    emoji: "🎭",
    notas: "Compartir tiempo juntos siempre cuenta.",
    loTengo: false,
  },
  {
    nombre: "Ejemplo: viaje a Japón",
    categoria: "Experiencias",
    precio: 60000,
    ganas: 3,
    link: null,
    imagen: null,
    emoji: "🗻",
    notas: "No pasa nada si no, pero ¿y si sí?",
    loTengo: false,
  },
];
