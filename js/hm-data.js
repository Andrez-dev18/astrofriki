(function () {
  "use strict";

  window.HM_DATA = {
    intro: {
      kicker: "Project Hail Mary · Tau Ceti y 40 Eridani",
      title: "HAIL MARY",
      subtitle: "Un viaje por Tau Ceti y 40 Eridani",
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
    },

    systems: [
      {
        id: "tauceti",
        name: "Tau Ceti",
        music: {
          src: "music/Daniel Pemberton - A Moment Project Hail Mary (Original Motion Picture Score) (mp3cut.net).mp3",
          title: "A Moment",
          volume: 0.5
        },
        tabLabel: "Tau Ceti",
        brandMark: "TC",
        brandLine1: "Tau Ceti",
        brandLine2: "Adrian · Project Hail Mary",
        stageLabel: "Escena 3D del sistema Tau Ceti con Adrian. Arrastra para orbitar, usa la rueda o la pinza para acercar y pulsa un planeta para abrir su ficha.",
        hint: ["Arrastra para orbitar", "Rueda o pinza para acercar", "Pulsa Adrian, Tau Ceti o la nave"],
        footer: "Adrian (Tau Ceti e) · Recreación procedural · Sin imágenes de la película",
        star: {
          id: "tauceti",
          isStar: true,
          name: "Tau Ceti",
          tag: "Estrella",
          dot: "#ffcf8a",
          kicker: "Tau Ceti · Estrella anfitriona",
          title: "Tau Ceti",
          lead: "Una estrella parecida al Sol, a unos 11,9 años luz, en la constelación de Cetus. En Project Hail Mary es el destino de la Hail Mary.",
          body: [
            "En esta escena es el centro del sistema: emite la luz que ilumina a Adrian y sirve para probar la corona, el resplandor y el terminador día-noche.",
            "La superficie, la granulación y la corona son una recreación procedural. Los datos de la ficha son reales; la apariencia es artística."
          ],
          facts: [
            { label: "Tipo", value: "Enana amarilla G8V" },
            { label: "Distancia", value: "11,9 años luz" },
            { label: "Constelación", value: "Cetus" },
            { label: "En la escena", value: "Estrella procedural" }
          ],
          look: {
            radius: 1.0,
            colors: ["#f25610", "#ffb84d", "#fff5d1"],
            halo: ["#ff6b1a", "#ffdb9e"]
          }
        },
        bodies: [
          {
            id: "adrian",
            name: "Adrian",
            tag: "Tau Ceti e",
            dot: "#b6ff2e",
            kicker: "Project Hail Mary · El mundo de las nubes verdes",
            title: "Adrian",
            lead: "Una super-Tierra rocosa envuelta en una atmósfera tan densa que oculta su superficie. Desde fuera parece un gigante gaseoso, pero lo que brilla no es gas: es un océano de nubes cargado de vida.",
            body: [
              "Adrian no es un gigante gaseoso: es una super-Tierra rocosa. Su densidad, 4,59 g/cm³, delata un interior de roca y metal; lo que vemos desde el espacio es una cubierta de nubes tan espesa que jamás deja ver el suelo.",
              "Su atmósfera es 91 % dióxido de carbono, 7 % metano, 1 % argón y trazas. El metano se destruye rápido bajo la luz de Tau Ceti, así que algo debe reponerlo constantemente: la primera gran pista de que Adrian hierve de vida.",
              "La luz de Tau Ceti y los pigmentos biológicos de sus nubes le dan ese aspecto marmolado, entre verde lima, esmeralda y ocres tostados. En la película su color no es el de un gas: es el de un ecosistema.",
              "Estas cifras son las que maneja la historia. En la astronomía real, Tau Ceti e sigue siendo un candidato no confirmado: los estudios más recientes no han logrado detectarlo."
            ],
            facts: [
              { label: "Tipo", value: "Super-Tierra rocosa" },
              { label: "Atmósfera", value: "91 % CO₂ · 7 % CH₄ · 1 % Ar" },
              { label: "Masa", value: "3,93 M⊕" },
              { label: "Radio", value: "1,68 R⊕" },
              { label: "Gravedad", value: "1,4 g" },
              { label: "Órbita", value: "0,552 UA · 168 días" },
              { label: "Densidad", value: "4,59 g/cm³" },
              { label: "Irradiancia", value: "2.180 W/m² (1,6 × Tierra)" }
            ],
            spoiler: {
              button: "Mostrar spoilers de la película",
              hideLabel: "Ocultar spoilers",
              title: "Lo que Adrian significa en la historia",
              paragraphs: [
                "Adrian es el planeta donde Grace y Rocky encuentran la solución. En la línea Petrova, entre Tau Ceti y Adrian, el Astrophage viaja hacia la atmósfera para reproducirse... pero la población que vuelve es demasiado pequeña. Algo se lo está comiendo.",
                "Grace y Rocky pescan una muestra en la atmósfera de Adrian y descubren al depredador: un microbio al que Grace bautiza como Taumoeba. Criado en laboratorio para sobrevivir al nitrógeno, el Taumoeba se convierte en la cura para el Sol y para Erid.",
                "El nombre lo elige Grace: Rocky llama al planeta con un sonido que Grace no puede pronunciar, así que lo llama Adrian, como la pareja de Rocky. La escena de recogida de muestras —con Grace flotando entre puntos rojos de Astrophage y auroras verdes y rojas sobre las nubes— es una de las secuencias más celebradas de la película."
              ],
              extraTitle: "Curiosidades",
              extra: [
                "¿Por qué hay auroras verdes y rojas? La luz de Tau Ceti puede romper el CO₂ y liberar oxígeno atómico, que brilla en verde; el rojo procede de otras emisiones atmosféricas.",
                "El metano es una huella biológica: sin una fuente viva que lo reponga, desaparecería en pocos años.",
                "En la novela la muestra se toma con una cadena de xenonite de unos 10 km; la película la convierte en una arriesgada «pesca espacial» con Grace fuera del casco.",
                "Diseño en pantalla: ILM creó un Adrián digital completo con remolinos inspirados en Júpiter. Ningún planeta del sistema solar tiene ese verde fluorescente; la película lo atribuye a vida en las nubes.",
                "El verdadero Tau Ceti e no está confirmado: estudios de 2025 no lo detectaron y el archivo de exoplanetas de la NASA lo marcó como falso positivo en 2026."
              ]
            },
            links: [
              { label: "NASA Science · The Science Behind Project Hail Mary", href: "https://science.nasa.gov/the-science-behind-project-hail-mary/" },
              { label: "Sky & Telescope · Explore the Worlds of Project Hail Mary", href: "https://skyandtelescope.org/astronomy-news/explore-the-worlds-of-project-hail-mary/" }
            ],
            look: {
              type: "adrian",
              orbit: 5.4,
              radius: 0.64,
              speed: 0.045,
              phase: 4.21,
              inclination: -3.0,
              tilt: 8,
              spin: 0.018,
              seed: 6.3,
              colors: ["#b6ff2e", "#1f8a46", "#c98f32"],
              atmo: "#d8ff5e",
              atmoStrength: 1.05,
              focusYaw: 0.68,
              focusPitch: 0.34
            }
          }
        ],
        ship: {
          id: "hailmary",
          name: "Hail Mary",
          tag: "Nave",
          dot: "#e6edf7",
          kicker: "Tau Ceti · La nave de la misión",
          title: "Hail Mary",
          lead: "La nave interestelar que la humanidad construye para llegar a Tau Ceti. Blanca, industrial y con forma de libélula: tres grandes depósitos de astrofago alrededor de un módulo tripulado y dos enormes paneles laterales.",
          body: [
            "La Hail Mary mide unos 100 metros y su diseño parte de la Estación Espacial Internacional: módulos cilíndricos, costillas, cables, conductos y paneles desgastados. Cada cápsula parece construida por un país distinto, como una misión verdaderamente internacional.",
            "En configuración de crucero su silueta recuerda a una libélula: tres grandes depósitos de astrofago dispuestos en triángulo alrededor de un módulo tripulado central, un hub cónico en la popa y dos enormes paneles oscuros a modo de alas, con largueros y travesaños.",
            "El astrofago es a la vez combustible y fuente de energía. Los tres motores de popa impulsan la nave a 1,5 g durante la primera mitad del viaje; después la nave gira 180° para frenar. Para generar gravedad artificial, el módulo tripulado puede separarse y girar alrededor del resto.",
            "Aquí la ves orbitando Adrian en su configuración de crucero. La escala está exagerada para que sea visible: en la realidad sería diminuta frente al planeta. Púlsala para seguirla de cerca y abrir esta ficha."
          ],
          facts: [
            { label: "Tipo", value: "Nave interestelar tripulada" },
            { label: "Longitud", value: "≈ 100 m" },
            { label: "Tripulación", value: "3 plazas · Grace" },
            { label: "Combustible", value: "Astrofago" },
            { label: "Propulsión", value: "3 motores · 1,5 g" },
            { label: "Gravedad", value: "Empuje o centrífuga" },
            { label: "Diseño", value: "Charles Wood · ILM" },
            { label: "En la escena", value: "Órbita estilizada a Adrian" }
          ],
          links: [
            { label: "Industrial Light & Magic · Project Hail Mary", href: "https://www.ilm.com/vfx/project-hail-mary/" },
            { label: "Project Hail Mary · For Your Consideration (Production Design)", href: "https://fyc.projecthailmary.com/" }
          ],
          look: {
            planetId: "adrian",
            orbit: 1.82,
            speed: 0.1,
            phase: 0.6,
            inclination: 20,
            length: 0.26,
            roll: 0,
            focusDistDesktop: 0.92,
            focusDistMobile: 1.1
          }
        }
      },

      {
        id: "eridani",
        name: "40 Eridani",
        music: {
          src: "music/Amaze Amaze Amaze (Life on Erid) Project Hail Mary (Original Motion Picture Score).mp3",
          title: "Amaze Amaze Amaze (Life on Erid)",
          volume: 0.55
        },
        gift: {
          src: "music/Harry Styles - Sign of the Times (Official Video) (mp3cut.net).mp3",
          title: "Sign of the Times",
          volume: 0.6,
          gallery: [
            { src: "img/image1.png", alt: "Ilustración de Grace junto a Rocky y una celda hexagonal acristalada." },
            { src: "img/image2.png", alt: "Ilustración de Grace y Rocky dentro de una estructura hexagonal con la frase «You just need someone to be brave for»." },
            { src: "img/image3.png", alt: "Dibujo de Rocky celebrando entre planetas con la frase «Amaze Amaze Amaze!»." },
            { src: "img/image4.png", alt: "Ilustración de Grace y Rocky descansando dentro de la nave, con un planeta al fondo." },
            { src: "img/image5.png", alt: "Ilustración de Grace y Rocky en la cabina de la nave mirando un planeta con anillos." },
            { src: "img/image6.png", alt: "Ilustración de Grace con traje espacial observando un planeta verde desde la nave." },
            { src: "img/image7.png", alt: "Ilustración de Grace y Rocky en una escotilla espacial junto a Erid." },
            { src: "img/image8.png", alt: "Ilustración de Grace y Rocky sentados en una playa mirando el mar." },
            { src: "img/image9.png", alt: "Ilustración de Grace y Rocky sentados frente al mar en un paisaje costero." },
            { src: "img/image10.png", alt: "Ilustración de Grace y Rocky recostados en una ladera colorida de Erid." },
            { src: "img/image11.png", alt: "Ilustración de Rocky y Grace frente a una gran formación rocosa." },
            { src: "img/image12.png", alt: "Ilustración de Grace con bastón junto a Rocky sobre fondo blanco." }
          ]
        },
        tabLabel: "40 Eridani",
        brandMark: "40",
        brandLine1: "40 Eridani A",
        brandLine2: "Erid · Project Hail Mary",
        stageLabel: "Escena 3D del sistema 40 Eridani con Erid y sus anillos. Arrastra para orbitar, usa la rueda o la pinza para acercar y pulsa un cuerpo para abrir su ficha.",
        hint: ["Arrastra para orbitar", "Rueda o pinza para acercar", "Pulsa Erid, 40 Eridani A o el Blip-A"],
        footer: "Erid (40 Eridani A b) · Recreación procedural · Sin imágenes de la película",
        star: {
          id: "eridani-a",
          isStar: true,
          name: "40 Eridani A",
          tag: "Enana K0V",
          dot: "#ff9d5c",
          kicker: "40 Eridani · Estrella anfitriona",
          title: "40 Eridani A",
          lead: "La estrella de Rocky: una enana naranja K0V a 16,3 años luz, en la constelación de Eridanus. También se llama Keid.",
          body: [
            "Forma un sistema triple con una enana blanca (40 Eridani B) y una enana roja (40 Eridani C). En Project Hail Mary, su luz baña a Erid, un mundo muy cercano y abrasador.",
            "En la escena, su luz naranja ilumina el planeta y los anillos. La superficie y la corona son una recreación procedural; los datos de la ficha son reales."
          ],
          facts: [
            { label: "Tipo", value: "Enana naranja K0V" },
            { label: "Distancia", value: "16,3 años luz" },
            { label: "Constelación", value: "Eridanus" },
            { label: "Sistema", value: "Triple (A, B y C)" }
          ],
          look: {
            radius: 0.9,
            colors: ["#a82f08", "#ff8530", "#ffe2b8"],
            halo: ["#ff6a20", "#ffcf96"]
          }
        },
        bodies: [
          {
            id: "erid",
            name: "Erid",
            tag: "40 Eridani A b",
            dot: "#6fe4ff",
            kicker: "40 Eridani · El hogar de Rocky",
            title: "Erid",
            lead: "El mundo de Rocky y los eridianos: una super-Tierra de atmósfera densa y amoniaco, oscura bajo la neblina y coronada, en la película, por un inmenso sistema de anillos azules.",
            body: [
              "Erid no está en Tau Ceti: orbita 40 Eridani A, una enana naranja a 16,3 años luz. Grace lo bautiza con el nombre de la estrella; su designación científica sería 40 Eridani A b.",
              "Es una super-Tierra rocosa: masa ≈ 8,47 M⊕, radio ≈ 2,02 R⊕ y gravedad ≈ 2,09 g. Su atmósfera es casi toda amoniaco, con unas 29 atmósferas de presión y unos 210 °C; aun así, la presión mantiene agua líquida en la superficie.",
              "La niebla y los microbios de la atmósfera bloquean casi toda la luz: el suelo es un mundo oscuro. Por eso los eridianos no tienen ojos y se orientan por ecolocalización. La película los rodea de anillos azul cian y carbón, con una fina banda ámbar.",
              "En la novela Erid no muestra anillos y Grace nunca lo visita; la película lo convierte en un mundo con anillos y en el nuevo hogar de Grace. Las cifras de esta ficha pertenecen a la historia; la ciencia real se explica aparte."
            ],
            facts: [
              { label: "Tipo", value: "Super-Tierra rocosa" },
              { label: "Atmósfera", value: "≈ 99 % amoniaco (NH₃)" },
              { label: "Masa", value: "8,47 M⊕" },
              { label: "Radio", value: "2,02 R⊕" },
              { label: "Gravedad", value: "2,09 g" },
              { label: "Presión", value: "≈ 29 atm" },
              { label: "Temperatura", value: "≈ 210 °C" },
              { label: "Día · Año", value: "≈ 5,1 h · ≈ 42 días" },
              { label: "Densidad", value: "5,71 g/cm³" },
              { label: "Sistema", value: "40 Eridani A · 16,3 años luz" }
            ],
            spoiler: {
              button: "Mostrar spoilers de la película",
              hideLabel: "Ocultar spoilers",
              title: "Lo que Erid significa en la historia",
              paragraphs: [
                "Erid es el hogar de Rocky, el ingeniero eridiano que se encuentra con Grace en Tau Ceti. Su estrella también está infectada por Astrophage, así que Rocky viajó hasta Tau Ceti buscando una solución.",
                "Al final, Grace renuncia a volver a la Tierra para rescatar a Rocky y llevarlo a casa. Los eridianos le construyen un biodomo con playa y clima terrestre, y Grace se queda en Erid enseñando ciencia a los niños eridianos.",
                "Los eridianos son criaturas de cinco patas con cuerpo rocoso, sin ojos, que «ven» con ecolocalización y hablan con acordes musicales. Su mundo es oscuro, caliente y pesado: un entorno que explica su biología."
              ],
              extraTitle: "Curiosidades",
              extra: [
                "Anillos en pantalla: la película dota a Erid de un sistema de anillos que no aparece en la novela. Los tonos cian, azul, carbón y ámbar son una licencia visual inspirada en la imagen de la película.",
                "¿Por qué no vemos su superficie? El amoniaco, la presión de 29 atmósferas y la neblina impiden que la luz llegue al suelo.",
                "40 Eridani A también es la estrella de Vulcan en Star Trek; en la vida real es un sistema triple, con una enana blanca y una enana roja acompañando a la estrella principal.",
                "El candidato 40 Eridani A b se anunció en 2018, pero en 2024 se demostró que la señal era actividad de la estrella: no hay un planeta confirmado."
              ]
            },
            links: [
              { label: "NASA Science · The Science Behind Project Hail Mary", href: "https://science.nasa.gov/the-science-behind-project-hail-mary/" },
              { label: "Sky & Telescope · Explore the Worlds of Project Hail Mary", href: "https://skyandtelescope.org/astronomy-news/explore-the-worlds-of-project-hail-mary/" },
              { label: "Raynault VFX · Project Hail Mary (look development de Erid)", href: "https://raynault.com/projects/project-hail-mary" }
            ],
            look: {
              type: "erid",
              orbit: 5.7,
              radius: 0.64,
              speed: 0.035,
              phase: 4.2,
              inclination: -4.0,
              tilt: -52,
              spin: 0.012,
              seed: 3.7,
              colors: ["#071c3d", "#2b8fd6", "#c7f4ff"],
              atmo: "#6fe4ff",
              atmoStrength: 1.25,
              focusYaw: -0.8,
              focusPitch: 0.3,
              focusZoom: 0.9,
              eridRings: true,
              glowOpacity: 0.85,
              ringSpin: 0.025
            }
          }
        ],
        ship: {
          id: "blip-a",
          name: "Blip-A",
          tag: "Nave",
          dot: "#aab3bf",
          kicker: "40 Eridani · La nave de Rocky",
          title: "Blip-A",
          lead: "La nave de Rocky: una fortaleza de xenonite con forma de horquilla alada, diseñada por una civilización que no ve y que habla con música.",
          body: [
            "«Blip-A» no es un nombre de verdad: es la etiqueta que el radar de la Hail Mary le asigna al detectar el primer objeto desconocido. Los eridianos no bautizan sus naves; para Rocky, simplemente es su nave.",
            "Está construida casi por completo de xenonite, un material de una dureza extrema que los eridianos moldean en formas imposibles. Por eso abundan las aristas vivas, los planos gigantes y los canales laberínticos: no parece soldada, parece extruida de una sola pieza, como un nido de pájaro hecho de origami.",
            "Su silueta es inconfundible: dos largos brazos paralelos en proa, un cuerpo central blindado, dos grandes alas en cruz y una popa corta con tres pequeñas boquillas. En la novela mide 139 metros, casi tres veces la Hail Mary; la película la hace aún más imponente.",
            "En la película, Grace entra en la Blip-A con un traje de xenonite. Dentro hay cuerdas y placas prismáticas que funcionan como instrumentos musicales, grabados que guardan cultura e historia y superficies reflectantes; no hay ventanas, porque sus tripulantes perciben el mundo por sonido.",
            "Aquí la ves orbitando Erid, su planeta, en una órbita estilizada que cruza visualmente el plano de los anillos. La escala está exagerada para que se vea; en la realidad sería una mota diminuta frente a Erid y sus anillos. Púlsala para seguirla de cerca y abrir esta ficha."
          ],
          facts: [
            { label: "Nombre", value: "Blip-A · etiqueta del radar" },
            { label: "Longitud", value: "≈ 139 m (novela) · mayor en la película" },
            { label: "Material", value: "Xenonite" },
            { label: "Tripulación", value: "Eridianos · Rocky" },
            { label: "Interior", value: "Amoniaco · 29 atm · 210 °C" },
            { label: "Propulsión", value: "Astrofago" },
            { label: "Diseño", value: "Charles Wood · Ivan Weightman · Will Htay" },
            { label: "En la escena", value: "Órbita estilizada a Erid" }
          ],
          links: [
            { label: "Project Hail Mary · For Your Consideration (The Blip A)", href: "https://fyc.projecthailmary.com/" },
            { label: "Will Htay · Project Hail Mary (diseño de la Blip-A)", href: "https://www.htaydesign.com/work/project-hail-mary" },
            { label: "Art From Film · Exploring the Alien Architecture of the Blip A", href: "https://artfromfilm.com/exploring-the-alien-architecture-of-project-hail-mary-the-blip-a/" }
          ],
          look: {
            model: "blip",
            planetId: "erid",
            orbit: 2.5,
            speed: 0.085,
            phase: 2.2,
            inclination: 24,
            length: 0.42,
            roll: 25,
            focusDistDesktop: 1.45,
            focusDistMobile: 1.7
          }
        }
      }
    ],

    petrova: {
      hint: ["Línea Petrova activada", "Vista infrarroja de Astrophage", "Pulsa Petrova o L para salir"]
    },

    about: {
      kicker: "Explorador · Dos sistemas",
      title: "Dos sistemas, un mismo espacio",
      lead: "Tau Ceti y 40 Eridani conviven en el mismo explorador 3D: Adrian, el mundo de las nubes verdes, y Erid, el hogar de Rocky coronado por anillos azules.",
      body: [
        "En el selector inferior puedes cambiar entre los dos sistemas. Tau Ceti está a unos 11,9 años luz de la Tierra y 40 Eridani A a unos 16,3; entre ambas estrellas hay unos 10 años luz. Son dos destinos distintos de la misma historia. En Tau Ceti, la Hail Mary orbita Adrian; en 40 Eridani, la Blip-A, la nave de Rocky, orbita Erid. Pulsa cualquiera de las dos naves para enfocarla y abrir su ficha.",
        "Adrian es una super-Tierra rocosa con una atmósfera de dióxido de carbono tan densa que oculta su superficie. Erid es otra super-Tierra, aún más masiva, con una atmósfera de amoniaco a 29 atmósferas; la película lo rodea de un gran sistema de anillos.",
        "Todos los mundos y estrellas son recreaciones procedurales inspiradas en la película. En la novela Erid no tiene anillos y Grace nunca lo visita; la película amplía su aspecto y su final. Aquí se separa lo que cuenta la ficción de lo que la astronomía sabe hoy.",
        "El cielo estrellado y la Vía Láctea son una licencia artística: en la película las estrellas casi desaparecen junto a los planetas muy iluminados. Las fichas de Adrian y Erid explican qué datos son de la historia y cuáles son científicos.",
        "En Tau Ceti, el botón Petrova del HUD activa la línea entre la estrella y Adrian: es el Astrophage en infrarrojo, invisible al ojo y visible a través del Petrovascope. La película lo rodó con infrarrojo real, LEDs sobre malla y agua entre cristales; aquí se recrea con un ribón de plasma y un enjambre de partículas rosa-rojas entre Tau Ceti y Adrian. Pulsa el botón o la tecla L para activarlo y desactivarlo."
      ],
      facts: [
        { label: "Motor", value: "WebGL puro" },
        { label: "Sistemas", value: "Tau Ceti · 40 Eridani" },
        { label: "Mundos", value: "Adrian · Erid" },
        { label: "Fase", value: "2 sistemas" },
        { label: "Estado real", value: "Candidatos no confirmados" }
      ],
      links: [
        { label: "NASA Science · The Science Behind Project Hail Mary", href: "https://science.nasa.gov/the-science-behind-project-hail-mary/" },
        { label: "Sky & Telescope · Explore the Worlds of Project Hail Mary", href: "https://skyandtelescope.org/astronomy-news/explore-the-worlds-of-project-hail-mary/" }
      ]
    }
  };
})();
