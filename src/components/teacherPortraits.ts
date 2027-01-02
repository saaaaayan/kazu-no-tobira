// The approved portraits, as published on the official site (kazu-no-tobira-official
// assets/characters-v8, df7a2ad7). They are copied byte for byte: no redrawing.
import type { ImageSourcePropType } from 'react-native';
import type { TeacherId } from '../domain/teachers';

export const teacherPortraits: Record<TeacherId, ImageSourcePropType> = {
  euler: require('../../assets/characters-v8/euler.webp'),
  gauss: require('../../assets/characters-v8/gauss.webp'),
  pythagoras: require('../../assets/characters-v8/pythagoras.webp'),
  euclid: require('../../assets/characters-v8/euclid.webp'),
  fermat: require('../../assets/characters-v8/fermat.webp'),
  newton: require('../../assets/characters-v8/newton.webp'),
  fibonacci: require('../../assets/characters-v8/fibonacci.webp'),
  riemann: require('../../assets/characters-v8/riemann.webp'),
};
