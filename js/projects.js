(function () {
  "use strict";

  var hmIntro = window.HM_DATA && window.HM_DATA.intro ? window.HM_DATA.intro : {
    kicker: "Project Hail Mary · Sistema Tau Ceti",
    title: "HAIL MARY",
    subtitle: "Un viaje al sistema Tau Ceti",
    lead: "Un explorador 3D con dos sistemas y dos naves en órbita: Tau Ceti con Adrian y la Hail Mary; y 40 Eridani con Erid, sus anillos azules y la Blip-A de Rocky.",
    cta: "Entrar al sistema",
    note: "Explorador 3D · Adrian, Erid, Hail Mary y Blip-A · Recreación artística · Incluye spoilers",
    meta: [
      { label: "Sistemas", value: "Tau Ceti · 40 Eridani" },
      { label: "Mundos", value: "Adrian · Erid" },
      { label: "Motor", value: "WebGL 3D" },
      { label: "Fase", value: "2 sistemas" }
    ],
    credit: "Proyecto de fans · Sin imágenes de la película · Recreación procedural"
  };

  window.PROJECTS = {
    defaultId: "m30",
    list: [
      {
        id: "m30",
        tabName: "M30",
        tabTag: "Nebulosa · Hubble",
        tabAria: "M30, cúmulo globular del telescopio Hubble",
        documentTitle: "M30 · Lecciones de una maestra estelar",
        metaDescription: "M30: un viaje interactivo por el cúmulo globular capturado por el telescopio Hubble. Explora la imagen, acerca y descubre sus estrellas.",
        themeColor: "#04050c",
        kicker: "Hubble · Picture of the Month · 5 nov 2026",
        title: "M30",
        subtitle: "Lecciones de una maestra estelar",
        lead: "Un viaje interactivo por el último cúmulo de estrellas capturado por el telescopio Hubble: miles de soles azules y dorados a 27.500 años luz.",
        cta: "Entrar al cúmulo",
        note: "",
        meta: [
          { label: "Objeto", value: "Messier 30 · NGC 7099" },
          { label: "Distancia", value: "27.500 años luz" },
          { label: "Constelación", value: "Capricornio" },
          { label: "Edad", value: "11.500–13.500 M de años" }
        ],
        credit: "ESA/Hubble & NASA, M. Libralato, G. Piotto, A. Sarajedini"
      },
      {
        id: "hailmary",
        tabName: "Project Hail Mary",
        tabTag: "Tau Ceti · 40 Eridani",
        tabAria: "Project Hail Mary, explorador 3D de Tau Ceti con Adrian y de 40 Eridani con Erid",
        documentTitle: "Project Hail Mary · Tau Ceti y 40 Eridani",
        metaDescription: "Explora en 3D Tau Ceti con Adrian, la Hail Mary y el modo infrarrojo de la línea Petrova, y 40 Eridani con Erid, sus anillos y la Blip-A de Rocky.",
        themeColor: "#120c08",
        kicker: hmIntro.kicker,
        title: hmIntro.title,
        subtitle: hmIntro.subtitle,
        lead: hmIntro.lead,
        cta: hmIntro.cta,
        note: hmIntro.note,
        meta: hmIntro.meta,
        credit: hmIntro.credit
      }
    ]
  };
})();
