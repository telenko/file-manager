import React from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { Text } from "react-native-paper";

export const LoadingOverlay = () => {
    // @TODO AI localize
    return <View style={styles.scrollOverlay} pointerEvents="auto">
        <View style={styles.scrollOverlayCard}>
            <ActivityIndicator size="large" color="#6200ee" />
            <Text style={styles.scrollOverlayTitle}>...please wait</Text>
        </View>
    </View>
}

const styles = StyleSheet.create({
    scrollOverlay: {
        ...StyleSheet.absoluteFillObject,
        backgroundColor: 'rgba(18, 18, 22, 0.35)',
        justifyContent: 'center',
        alignItems: 'center',
        zIndex: 20,
    },
    scrollOverlayCard: {
        backgroundColor: '#ffffff',
        paddingHorizontal: 28,
        paddingVertical: 22,
        borderRadius: 14,
        alignItems: 'center',
        gap: 12,
        elevation: 6,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 3 },
        shadowOpacity: 0.16,
        shadowRadius: 8,
    },
    scrollOverlayTitle: {
        fontSize: 15,
        fontWeight: '600',
        color: '#1c1b1f',
    },
});