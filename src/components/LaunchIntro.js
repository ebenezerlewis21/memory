import React, { useEffect, useRef } from 'react';
import {
  Animated,
  Easing,
  Image,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { CARD_BACK_IMAGE } from '../constants/cardImages';

const CARD_IMAGES = [
  require('../../assets/cards/card_01.png'),
  require('../../assets/cards/card_02.png'),
  require('../../assets/cards/card_03.png'),
];

export function LaunchIntro({ onFinish }) {
  const { width } = useWindowDimensions();
  const overlayOpacity = useRef(new Animated.Value(1)).current;
  const logoScale = useRef(new Animated.Value(0.82)).current;
  const logoOpacity = useRef(new Animated.Value(0)).current;
  const cardFan = useRef(new Animated.Value(0)).current;
  const titleRise = useRef(new Animated.Value(18)).current;
  const shine = useRef(new Animated.Value(0)).current;

  const cardGap = Math.min(width * 0.18, 64);

  useEffect(() => {
    const intro = Animated.sequence([
      Animated.parallel([
        Animated.timing(logoOpacity, {
          toValue: 1,
          duration: 340,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.spring(logoScale, {
          toValue: 1,
          friction: 7,
          tension: 72,
          useNativeDriver: true,
        }),
      ]),
      Animated.parallel([
        Animated.timing(cardFan, {
          toValue: 1,
          duration: 720,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(titleRise, {
          toValue: 0,
          duration: 520,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(shine, {
          toValue: 1,
          duration: 880,
          easing: Easing.inOut(Easing.cubic),
          useNativeDriver: true,
        }),
      ]),
      Animated.delay(1900),
      Animated.timing(overlayOpacity, {
        toValue: 0,
        duration: 420,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]);

    intro.start(({ finished }) => {
      if (finished) onFinish();
    });

    return () => intro.stop();
  }, [cardFan, logoOpacity, logoScale, onFinish, overlayOpacity, shine, titleRise]);

  const makeCardTransform = (index) => {
    const rotations = ['-15deg', '0deg', '15deg'];
    const positions = [-cardGap, 0, cardGap];

    return [
      {
        translateX: cardFan.interpolate({
          inputRange: [0, 1],
          outputRange: [0, positions[index]],
        }),
      },
      {
        translateY: cardFan.interpolate({
          inputRange: [0, 1],
          outputRange: [22, index === 1 ? -8 : 8],
        }),
      },
      {
        rotate: cardFan.interpolate({
          inputRange: [0, 1],
          outputRange: ['0deg', rotations[index]],
        }),
      },
      {
        scale: cardFan.interpolate({
          inputRange: [0, 1],
          outputRange: [0.88, index === 1 ? 1.04 : 0.96],
        }),
      },
    ];
  };

  return (
    <Animated.View
      pointerEvents="none"
      style={[styles.overlay, { opacity: overlayOpacity }]}
    >
      <View pointerEvents="none" style={styles.backdrop}>
        <View style={[styles.light, styles.lightTop]} />
        <View style={[styles.light, styles.lightBottom]} />
      </View>

      <Animated.View
        style={[
          styles.logoMark,
          { opacity: logoOpacity, transform: [{ scale: logoScale }] },
        ]}
      >
        <Image source={CARD_BACK_IMAGE} style={styles.logoCard} resizeMode="contain" />
      </Animated.View>

      <View style={styles.cardStage}>
        {CARD_IMAGES.map((source, index) => (
          <Animated.View
            key={index}
            style={[
              styles.playingCard,
              index === 1 ? styles.featuredCard : null,
              { opacity: cardFan, transform: makeCardTransform(index) },
            ]}
          >
            <Image source={source} style={styles.cardImage} resizeMode="contain" />
          </Animated.View>
        ))}

        <Animated.View
          style={[
            styles.shine,
            {
              opacity: shine.interpolate({
                inputRange: [0, 0.3, 0.8, 1],
                outputRange: [0, 0.7, 0.35, 0],
              }),
              transform: [
                {
                  translateX: shine.interpolate({
                    inputRange: [0, 1],
                    outputRange: [-140, 140],
                  }),
                },
                { rotate: '-18deg' },
              ],
            },
          ]}
        />
      </View>

      <Animated.View
        style={[
          styles.titleBlock,
          { opacity: logoOpacity, transform: [{ translateY: titleRise }] },
        ]}
      >
        <Text style={styles.brand}>MEMORY MATCH</Text>
        <Text style={styles.gameTitle}>PRO</Text>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFill,
    zIndex: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(217, 155, 114, 0.72)',
  },
  backdrop: {
    ...StyleSheet.absoluteFill,
    overflow: 'hidden',
  },
  light: {
    position: 'absolute',
    width: 280,
    height: 280,
    borderRadius: 140,
  },
  lightTop: {
    top: -92,
    right: -76,
    backgroundColor: 'rgba(255, 224, 197, 0.38)',
  },
  lightBottom: {
    left: -96,
    bottom: -84,
    backgroundColor: 'rgba(185, 119, 79, 0.32)',
  },
  logoMark: {
    width: 82,
    height: 82,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 34,
    borderWidth: 1,
    borderColor: '#38241d',
    backgroundColor: '#d99b72',
    shadowColor: '#f4c65b',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.3,
    shadowRadius: 22,
    elevation: 10,
  },
  logoCard: {
    width: 54,
    height: 54,
  },
  cardStage: {
    width: 230,
    height: 152,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 34,
  },
  playingCard: {
    position: 'absolute',
    width: 88,
    height: 124,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.28)',
    backgroundColor: '#b9774f',
  },
  featuredCard: {
    borderColor: '#38241d',
    backgroundColor: '#d99b72',
  },
  cardImage: {
    width: '100%',
    height: '100%',
  },
  shine: {
    position: 'absolute',
    width: 46,
    height: 190,
    borderRadius: 23,
    backgroundColor: 'rgba(255, 224, 197, 0.28)',
  },
  titleBlock: {
    alignItems: 'center',
  },
  brand: {
    color: '#fff4e8',
    fontSize: 32,
    fontWeight: '900',
    letterSpacing: 3,
    textShadowColor: '#38241d',
    textShadowOffset: { width: 4, height: 6 },
    textShadowRadius: 1,
  },
  gameTitle: {
    marginTop: 6,
    color: '#fff4e8',
    fontSize: 48,
    lineHeight: 52,
    fontWeight: '900',
    letterSpacing: 8,
    textShadowColor: '#38241d',
    textShadowOffset: { width: 5, height: 7 },
    textShadowRadius: 1,
  },
});
