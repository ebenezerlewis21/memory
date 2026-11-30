import { Platform } from 'react-native';

const loadedSounds = {};
const soundSources = {
  flip: require('../../assets/sounds/flip.wav'),
  match: require('../../assets/sounds/match.wav'),
  mismatch: require('../../assets/sounds/mismatch.wav'),
  win: require('../../assets/sounds/win.wav'),
  money: require('../../assets/sounds/money.wav'),
  lose: require('../../assets/sounds/mismatch.wav'),
};
let audioModule = null;

export async function preloadSounds() {
  try {
    audioModule = require('expo-audio');
    await audioModule.setAudioModeAsync({
      playsInSilentMode: true,
      interruptionMode: 'mixWithOthers',
    });
    Object.entries(soundSources).forEach(([type, source]) => {
      const player = audioModule.createAudioPlayer(source);
      player.volume = 0.65;
      loadedSounds[type] = player;
    });
  } catch (_) {}
}

export async function unloadSounds() {
  Object.values(loadedSounds).forEach((player) => {
    try {
      player.remove();
    } catch (_) {}
  });
  Object.keys(loadedSounds).forEach((type) => delete loadedSounds[type]);
  audioModule = null;
}

export function playSound(type, enabled = true) {
  const player = enabled ? loadedSounds[type] : null;
  if (!player) return;

  try {
    player.seekTo(0).then(() => player.play()).catch(() => player.play());
  } catch (_) {
    try {
      player.play();
    } catch (_) {}
  }
}

export async function triggerHaptic(type, enabled = true) {
  if (!enabled || Platform.OS === 'web') return;
  try {
    const Haptics = require('expo-haptics');
    switch (type) {
      case 'flip':
        await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        break;
      case 'match':
        await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        break;
      case 'mismatch':
        await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
        break;
      case 'win':
        await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        break;
      default:
        await Haptics.selectionAsync();
    }
  } catch (_) {}
}
