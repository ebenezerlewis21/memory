import React, { useState } from 'react';
import { StyleSheet, Pressable, Image, Text, View } from 'react-native';

export function MemoryCard({
  symbol,
  source,
  isFlipped,
  isMatched,
  onPress,
  size,
  theme,
}) {
  const padding = size < 44 ? 3 : size < 60 ? 5 : 8;
  const [hovered, setHovered] = useState(false);

  return (
    <Pressable
      onPress={onPress}
      disabled={isFlipped || isMatched}
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      style={[
        styles.wrapper,
        {
          width: size,
          height: size,
          zIndex: isFlipped || isMatched ? 10 : 1,
          elevation: isFlipped || isMatched ? 10 : hovered ? 7 : 1,
          transform: [{ scale: hovered && !isFlipped && !isMatched ? 1.06 : 1 }],
          cursor: 'pointer',
        },
      ]}
    >
      <View
        style={[
          styles.face,
          {
            backgroundColor: isFlipped || isMatched ? theme.cardFront : theme.cardBack,
            borderColor: isMatched ? theme.cardMatchedBorder : (isFlipped ? theme.primary : theme.border),
            borderWidth: isMatched ? 3 : 2,
            padding,
            shadowColor: '#38241d',
            shadowOffset: { width: 0, height: isFlipped || isMatched ? 7 : 4 },
            shadowOpacity: isFlipped || isMatched ? 0.45 : 0.28,
            shadowRadius: isFlipped || isMatched ? 9 : 5,
            elevation: isFlipped || isMatched ? 10 : 4,
          },
        ]}
      >
        {isFlipped || isMatched ? (
          source ? (
            <Image source={source} style={styles.playingCardImage} resizeMode="contain" />
          ) : (
            <View
              style={[
                styles.symbolPlate,
                {
                  backgroundColor: '#ffe0c5',
                  borderColor: '#38241d',
                  width: Math.max(38, size - padding * 2),
                  height: Math.max(38, size - padding * 2),
                },
              ]}
            >
              <Text
                adjustsFontSizeToFit
                numberOfLines={1}
                style={[styles.symbolText, { color: '#171717' }, size < 44 && styles.smallSymbol]}
              >
                {symbol}
              </Text>
            </View>
          )
        ) : (
          <View style={[styles.cardBackPattern, { borderColor: theme.modalCardBorder }]}> 
            <View style={[styles.cardBackInner, { borderColor: theme.modalButton }]}> 
              <Text style={[styles.cardBackIcon, { color: theme.modalText }]}>◆</Text>
            </View>
          </View>
        )}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    margin: 3,
  },
  face: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: 10,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1,
  },
  playingCardImage: {
    width: '100%',
    height: '100%',
  },
  cardBackPattern: {
    width: '82%',
    height: '82%',
    borderRadius: 8,
    borderWidth: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardBackInner: {
    width: '78%',
    height: '78%',
    borderRadius: 6,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardBackIcon: {
    fontSize: 24,
    fontWeight: '900',
  },
  symbolPlate: {
    borderWidth: 2,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  symbolText: {
    fontSize: 22,
    fontWeight: '900',
    textAlign: 'center',
  },
  smallSymbol: {
    fontSize: 13,
  },
});
