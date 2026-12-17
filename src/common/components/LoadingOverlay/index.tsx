import React from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { Text } from "react-native-paper";
import { useTheme } from "../../../theme";
import { MaterialLoader } from "../MaterialLoader";

export const LoadingOverlay = () => {
    const theme = useTheme();
    // @TODO AI localize
    return <View style={[styles.scrollOverlay, { backgroundColor: theme.overlayColor }]} pointerEvents="auto">
        <View
            style={[
                styles.scrollOverlayCard,
                {
                    backgroundColor: theme.surfaceColor,
                    shadowColor: theme.shadowColor,
                    borderRadius: theme.radii.xxlarge,
                },
            ]}>
            <MaterialLoader speed={2} size={40} />
            <Text style={[styles.scrollOverlayTitle, { color: theme.textColor }]}>...please wait</Text>
        </View>
    </View>
}

const styles = StyleSheet.create({
    scrollOverlay: {
        ...StyleSheet.absoluteFillObject,
        justifyContent: 'center',
        alignItems: 'center',
        zIndex: 20,
    },
    scrollOverlayCard: {
        paddingHorizontal: 28,
        paddingVertical: 22,
        alignItems: 'center',
        gap: 12,
        elevation: 6,
        shadowOffset: { width: 0, height: 3 },
        shadowOpacity: 0.16,
        shadowRadius: 8,
    },
    scrollOverlayTitle: {
        fontSize: 15,
        fontWeight: '600',
    },
});