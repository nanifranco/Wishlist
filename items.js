// ✦ Tu lista. Edita aquí y la página se actualiza sola.
//
// Campos:
//   nombre     → lo que quieres (obligatorio)
//   categoria  → texto libre; se vuelve un filtro automáticamente
//   precio     → número en MXN (o null si no sabes)
//   ganas      → 3 = lo quiero muchísimo · 2 = mucho · 1 = estaría padre
//   link       → dónde se compra (o null)
//   imagen     → URL de una foto (o null y se usa el emoji)
//   emoji      → se muestra si no hay imagen
//   notas      → talla, color, modelo, "cualquiera de estos sirve", etc.
//   loTengo    → true cuando ya te lo regalaron (sale tachado)
//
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
    notas: "Color negro o blanco, cualquiera.",
    loTengo: false,
  },
  {
    nombre: "Ejemplo: libro de dirección de arte",
    categoria: "Cine",
    precio: 600,
    ganas: 2,
    link: null,
    imagen: null,
    emoji: "🎬",
    notas: "",
    loTengo: false,
  },
  {
    nombre: "Ejemplo: set de cinceles para madera",
    categoria: "Taller",
    precio: 900,
    ganas: 2,
    link: null,
    imagen: null,
    emoji: "🪚",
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
    notas: "Algo que te recuerde a mí 🙂",
    loTengo: true,
  },
];
