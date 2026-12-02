package com.fitsensemobile.location

import org.junit.Assert.assertEquals
import org.junit.Test

class LocationForegroundServiceCaloriesTest {

    @Test
    fun `standing still or GPS jitter under 10m burns 0 calories`() {
        assertEquals(0.0, LocationForegroundService.computeCalories("RUNNING", 900, 0.0), 0.0)
        assertEquals(0.0, LocationForegroundService.computeCalories("WALKING", 600, 9.9), 0.0)
        assertEquals(0.0, LocationForegroundService.computeCalories("CYCLING", 300, 5.0), 0.0)
    }

    @Test
    fun `running uses distance and speed-aware factor`() {
        // 5km in 25 mins (3.33 m/s), 70kg -> 362.6 kcal
        assertEquals(362.6, LocationForegroundService.computeCalories("RUNNING", 1500, 5000.0), 0.05)
        // Slow walking speed while RUNNING mode selected -> walking factor 0.65 -> 45.5 kcal
        assertEquals(45.5, LocationForegroundService.computeCalories("RUNNING", 1200, 1000.0), 0.05)
    }

    @Test
    fun `walking and cycling compute distance-based calories`() {
        assertEquals(91.0, LocationForegroundService.computeCalories("WALKING", 1800, 2000.0), 0.05)
        assertEquals(315.0, LocationForegroundService.computeCalories("CYCLING", 1800, 10000.0), 0.05)
    }
}
