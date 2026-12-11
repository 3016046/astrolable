/**
 * Short "Learn more" texts: what each constellation represents and where it
 * came from. Hand-written for Astrolable (d3-celestial has no such text).
 *
 * Fact-checked against Ian Ridpath's "Star Tales" (ianridpath.com/startales)
 * in December 2026; 12 texts were corrected. Myths often exist in several
 * versions; these give one common version. Keep each to 1–2 short sentences.
 */

import type { ConstellationId } from '../../src/lib/types.ts';

/** Who introduced the constellation. Used for the "Origin" line. */
const ORIGINS: { label: string; ids: ConstellationId[] }[] = [
  {
    label: 'Ancient: one of the 48 listed by Ptolemy (2nd century)',
    ids: [
      'And', 'Aqr', 'Aql', 'Ara', 'Ari', 'Aur', 'Boo', 'Cnc', 'CMa', 'CMi', 'Cap', 'Cas', 'Cen', 'Cep', 'Cet', 'CrA',
      'CrB', 'Crv', 'Crt', 'Cyg', 'Del', 'Dra', 'Equ', 'Eri', 'Gem', 'Her', 'Hya', 'Leo', 'Lep', 'Lib', 'Lup', 'Lyr',
      'Oph', 'Ori', 'Peg', 'Per', 'Psc', 'PsA', 'Sge', 'Sgr', 'Sco', 'Ser', 'Tau', 'Tri', 'UMa', 'UMi', 'Vir',
    ],
  },
  {
    label: 'Ancient: part of the ship Argo Navis, split into three by Lacaille (1750s)',
    ids: ['Car', 'Pup', 'Vel'],
  },
  {
    label: 'Introduced by Dutch navigators Keyser and de Houtman (1590s)',
    ids: ['Aps', 'Cha', 'Dor', 'Gru', 'Hyi', 'Ind', 'Mus', 'Pav', 'Phe', 'TrA', 'Tuc', 'Vol'],
  },
  { label: 'Introduced by Petrus Plancius (1590s–1610s)', ids: ['Col', 'Cam', 'Mon'] },
  { label: 'Introduced by Johannes Hevelius (1680s)', ids: ['CVn', 'Lac', 'LMi', 'Lyn', 'Sct', 'Sex', 'Vul'] },
  {
    label: 'Introduced by Nicolas-Louis de Lacaille (1750s)',
    ids: ['Ant', 'Cae', 'Cir', 'For', 'Hor', 'Men', 'Mic', 'Nor', 'Oct', 'Pic', 'Pyx', 'Ret', 'Scl', 'Tel'],
  },
  { label: 'Ancient star group, made a constellation in the 16th century', ids: ['Com'] },
  { label: 'Once part of Centaurus, made separate in the 16th–17th centuries', ids: ['Cru'] },
];

export function originOf(id: ConstellationId): string {
  const group = ORIGINS.find((g) => g.ids.includes(id));
  if (!group) throw new Error(`No origin for ${id}`);
  return group.label;
}

export const STORIES: Record<ConstellationId, string> = {
  And: 'Princess Andromeda, chained to a rock as a sacrifice to the sea monster Cetus and rescued by Perseus. It holds the Andromeda Galaxy, the most distant thing most people can see with the naked eye.',
  Ant: 'An air pump, a then-new scientific instrument, named by Lacaille while he mapped the southern sky.',
  Aps: 'A bird of paradise. Its name means "without feet", from an old European belief that these birds had none.',
  Aqr: 'The water bearer, often linked to Ganymede, cupbearer to the Greek gods. Ancient peoples tied this whole region of sky to water.',
  Aql: 'The eagle that carried the thunderbolts of Zeus. Its bright star Altair is one corner of the Summer Triangle.',
  Ara: 'An altar, where in Greek myth the gods swore loyalty to each other before their war with the Titans.',
  Ari: 'The ram with the golden fleece, which Jason and the Argonauts later sailed to find.',
  Aur: 'A charioteer, often said to be Erichthonius, a legendary king of Athens. Its star Capella is the sixth brightest in the night sky.',
  Boo: 'A herdsman, driving the Great Bear around the pole. Arcturus is the brightest star in the northern half of the sky.',
  Cae: "An engraver's chisel. It is one of the faintest constellations.",
  Cam: 'A giraffe: large but faint, filling the empty sky near the north celestial pole.',
  Cnc: 'A crab that bit Heracles on the foot while he fought the Hydra. He crushed it, and Hera, his enemy, placed it in the sky. It holds the Beehive Cluster (M44).',
  CVn: 'The hunting dogs held on a leash by Boötes. It holds the Whirlpool Galaxy (M51).',
  CMa: "Orion's larger hunting dog. Sirius, the Dog Star, is the brightest star in the night sky.",
  CMi: "Orion's smaller dog, marked by just two bright stars: Procyon and Gomeisa.",
  Cap: 'The sea goat, half goat and half fish, often linked to the god Pan. Its story goes back to Babylonian times.',
  Car: 'Usually called the keel, though it really stands for the hull of the Argo, the ship of Jason and the Argonauts. Canopus is the second brightest star in the night sky.',
  Cas: 'Queen Cassiopeia, who boasted that she was more beautiful than the sea nymphs. As punishment she circles the pole, upside down half the time. Her W shape is easy to spot.',
  Cen: 'A centaur, half man and half horse, often said to be the wise teacher Chiron. Alpha Centauri is the closest star system to the Sun.',
  Cep: 'King Cepheus, husband of Cassiopeia and father of Andromeda. Delta Cephei gave its name to Cepheid stars, which astronomers use to measure cosmic distances.',
  Cet: 'The sea monster sent to devour Andromeda, killed by Perseus. It holds Mira, a famous star that brightens and fades over about 11 months.',
  Cha: 'A chameleon, a lizard that can change colour, lying close to the south celestial pole.',
  Cir: "A drawing compass, set beside the Centaur's front legs.",
  Col: 'A dove, often said to be the one Noah sent out from the ark.',
  Com: "Berenice's Hair, after Queen Berenice II of Egypt, who cut off her hair as an offering for her husband's safe return from war.",
  CrA: 'The southern crown: a small arc of stars, known since ancient times, at the feet of Sagittarius.',
  CrB: 'The crown Ariadne wore when she married the god Dionysus. After the wedding he tossed it into the sky, where its jewels became stars.',
  Crv: 'The crow sent by Apollo to fetch water in a cup. It came back late and lied, so Apollo set it in the sky forever kept from the cup (Crater).',
  Crt: 'The cup of Apollo, from the same story as Corvus the crow.',
  Cru: 'The Southern Cross, smallest of all 88 constellations. It appears on the flags of Australia, New Zealand, Brazil, Papua New Guinea and Samoa.',
  Cyg: 'A swan, often said to be Zeus in disguise. Its bright stars form the Northern Cross along the Milky Way, and Deneb is a corner of the Summer Triangle.',
  Del: 'The dolphin that persuaded the sea nymph Amphitrite to marry Poseidon.',
  Dor: 'A dolphinfish (mahi-mahi), often drawn as a goldfish. It holds most of the Large Magellanic Cloud, a small galaxy next to ours.',
  Dra: 'The dragon Ladon, which guarded the golden apples of the Hesperides. Its star Thuban was the pole star about 5,000 years ago.',
  Equ: 'A little horse (a colt), the second smallest constellation.',
  Eri: "A great river, said to be where Phaethon fell after losing control of the Sun's chariot. Its brightest star, Achernar, means \"end of the river\".",
  For: "A chemist's furnace, named by Lacaille. It holds the Hubble Ultra Deep Field, one of the deepest pictures of the universe ever taken.",
  Gem: 'The twins Castor and Pollux. When mortal Castor died, Pollux asked to share his immortality, so the brothers were placed in the sky together.',
  Gru: 'A crane, the long-legged wading bird. One of its stars once marked the tip of the tail of Piscis Austrinus, the Southern Fish.',
  Her: 'Heracles, hero of the twelve labours, shown kneeling. It holds the Great Globular Cluster in Hercules (M13).',
  Hor: 'A pendulum clock, one of the scientific instruments Lacaille honoured in the southern sky.',
  Hya: 'The many-headed Hydra that Heracles fought. It is the largest of all 88 constellations.',
  Hyi: 'The lesser water snake, winding near the south celestial pole between the two Magellanic Clouds.',
  Ind: 'An Indian: a native person of the lands the Dutch navigators visited.',
  Lac: 'A lizard, squeezed in between Cygnus and Andromeda.',
  Leo: 'The Nemean lion, killed by Heracles as the first of his labours. A backwards question mark of stars, the Sickle, forms its head.',
  LMi: 'A little lion, placed by Hevelius in the gap just above Leo. It has only a few faint stars.',
  Lep: 'A hare, crouching at the feet of Orion the hunter.',
  Lib: 'The scales of justice, held by the goddess Astraea. Long ago its stars were the claws of the Scorpion next door.',
  Lup: 'A wild animal, pictured since ancient times impaled on a pole held by the Centaur. It only became a wolf in the Renaissance.',
  Lyn: 'A lynx. Hevelius said you would need the eyes of a lynx to see its faint stars.',
  Lyr: "The lyre of Orpheus, whose music could charm anything. Vega is a corner of the Summer Triangle.",
  Men: 'Table Mountain, named after the mountain above Cape Town where Lacaille observed. It holds part of the Large Magellanic Cloud.',
  Mic: 'A microscope, another of the instruments Lacaille placed among the stars. Its stars are all faint.',
  Mon: 'A unicorn, lying in the Milky Way between Orion and Canis Minor.',
  Mus: 'A fly, just south of the Southern Cross. For about two centuries it was often mistakenly called the Bee.',
  Nor: "A carpenter's square, used to draw right angles.",
  Oct: 'An octant, an instrument for navigation. It contains the south celestial pole, which has no bright pole star.',
  Oph: 'The serpent bearer, often said to be Asclepius, a healer who could raise the dead. The Sun passes through it every year, although it is not one of the traditional zodiac signs.',
  Ori: 'Orion, the great hunter, killed by a scorpion. That is why Orion sets as Scorpius rises. Its Belt of three stars makes it one of the easiest constellations to find.',
  Pav: 'A peacock, a bird the Dutch navigators may have seen on their voyages to the East Indies. Its brightest star is itself called Peacock.',
  Peg: 'The winged horse that sprang from Medusa when Perseus cut off her head. The Great Square of Pegasus marks its body.',
  Per: 'The hero Perseus, who killed Medusa and rescued Andromeda. His star Algol, "the demon star", marks Medusa\'s severed head and dims every few days.',
  Phe: 'The phoenix, the mythical bird reborn from its own ashes.',
  Pic: "A painter's easel, named by Lacaille. Its star Beta Pictoris is young, with a dusty disc and at least two giant planets.",
  Psc: 'Two fish tied together by a cord: Aphrodite and Eros, escaping the monster Typhon. The point where the Sun crosses the equator in March now lies in Pisces.',
  PsA: 'The southern fish, drinking the water poured by Aquarius. Its star Fomalhaut is one of the brightest in the autumn sky.',
  Pup: 'The stern (poop deck) of the Argo, the ship of Jason and the Argonauts.',
  Pyx: "A mariner's compass, placed next to the old ship Argo.",
  Ret: "A reticle: the diamond-shaped opening in Lacaille's telescope eyepiece, which he used to time stars and measure their positions.",
  Sge: 'An arrow, the third smallest constellation, sometimes said to be one shot by Heracles.',
  Sgr: 'The archer, a centaur aiming at the Scorpion. The centre of our Milky Way lies in this direction, and its bright stars form a Teapot.',
  Sco: 'The scorpion that killed Orion. Its red heart, Antares, means "like Mars", for its colour (often given as "rival of Mars").',
  Scl: "A sculptor's workshop. The south pole of our galaxy lies here.",
  Sct: 'A shield, named in honour of the Polish king John III Sobieski.',
  Ser: 'The serpent held by Ophiuchus. It is the only constellation split in two: Serpens Caput (the head) and Serpens Cauda (the tail).',
  Sex: 'A sextant, like the one Hevelius used to measure star positions.',
  Tau: 'The bull, often said to be Zeus in disguise carrying off Europa. It holds the Pleiades and the Hyades star clusters, with red Aldebaran as its eye.',
  Tel: 'A telescope, honouring the instrument that changed astronomy. Lacaille named it in the 1750s.',
  Tri: 'A triangle of three stars. It holds the Triangulum Galaxy (M33).',
  TrA: 'The southern triangle, brighter and more compact than its northern cousin.',
  Tuc: 'A toucan. It holds the Small Magellanic Cloud and the great globular cluster 47 Tucanae.',
  UMa: 'The Great Bear: Callisto, turned into a bear and placed in the sky by Zeus. Its seven brightest stars form the Big Dipper (the Plough), which points to the North Star.',
  UMi: 'The Little Bear, said to be Ida, one of the nymphs who nursed the baby Zeus. Polaris, the North Star, is the tip of its tail.',
  Vel: 'The sails of the Argo, the ship of Jason and the Argonauts.',
  Vir: 'The maiden, usually Dike, goddess of justice (also called Astraea), holding an ear of wheat (the star Spica). It is the second largest constellation.',
  Vol: 'A flying fish, one of the animals sailors saw on the voyages south. It leaps beside the keel of the ship Argo (Carina).',
  Vul: 'A little fox, first drawn with a goose in its jaws. It holds the Dumbbell Nebula (M27).',
};
