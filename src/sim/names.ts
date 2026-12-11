// Names for politicians, drawn from the world's seeded random stream.
import { nextInt, type Rng } from './rng';

const FIRST = [
  'Ada', 'Bram', 'Cora', 'Dev', 'Elin', 'Farid', 'Greta', 'Hal', 'Ines', 'Joss',
  'Kemi', 'Lior', 'Mara', 'Nils', 'Odile', 'Pax', 'Quinn', 'Rosa', 'Sami', 'Tova',
  'Ugo', 'Vera', 'Wen', 'Xavi', 'Yara', 'Zane', 'Alba', 'Bryn', 'Cato', 'Dara',
  'Esme', 'Flynn', 'Gil', 'Hana', 'Ivo', 'Juno', 'Kai', 'Lena', 'Milo', 'Nadia',
  'Orin', 'Priya', 'Rafe', 'Selin', 'Teo', 'Una', 'Viggo', 'Willa', 'Yusuf', 'Zora',
];

const LAST = [
  'Ashdown', 'Bellamy', 'Carrow', 'Dunmore', 'Elsworth', 'Fairley', 'Garrick', 'Hale', 'Ivers', 'Jessop',
  'Kettering', 'Lowry', 'Marsh', 'Northcote', 'Okafor', 'Pell', 'Quarry', 'Renner', 'Salt', 'Thorne',
  'Underhill', 'Vance', 'Whitlock', 'Yardley', 'Abara', 'Brandt', 'Castell', 'Delacroix', 'Eriksen', 'Ferro',
  'Grieve', 'Holm', 'Ishii', 'Juarez', 'Kowal', 'Lindqvist', 'Moreau', 'Nakamura', 'Oduya', 'Petrov',
  'Rasmussen', 'Sorensen', 'Tamura', 'Varga', 'Weller', 'Achebe', 'Banerjee', 'Costa', 'Dahl', 'Moss',
];

export function personName(rng: Rng): string {
  return `${FIRST[nextInt(rng, FIRST.length)]} ${LAST[nextInt(rng, LAST.length)]}`;
}
