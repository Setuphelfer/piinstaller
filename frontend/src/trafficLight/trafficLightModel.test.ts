import { describe, expect, it } from 'vitest'
import {
  deriveBackupCompanionStatus,
  deriveBackupSafetyTrafficLight,
  deriveMonitoringOverallTrafficLight,
  trafficLightStateToLamp,
  worstTrafficLightLamp,
} from './trafficLightModel'

describe('trafficLightModel H.2', () => {
  it('worstTrafficLightLamp keeps legacy outputs', () => {
    expect(worstTrafficLightLamp([])).toBe('yellow')
    expect(worstTrafficLightLamp(['green', 'red', 'yellow'])).toBe('red')
    expect(worstTrafficLightLamp(['green', 'yellow'])).toBe('yellow')
  })

  it('trafficLightStateToLamp maps unknown to yellow', () => {
    expect(trafficLightStateToLamp('unknown')).toBe('yellow')
    expect(trafficLightStateToLamp('green')).toBe('green')
    expect(trafficLightStateToLamp('red')).toBe('red')
  })

  it('deriveMonitoringOverallTrafficLight unchanged shape', () => {
    const out = deriveMonitoringOverallTrafficLight(null)
    expect(out.lamp).toBe('yellow')
    expect(out.copyKey).toBe('stack_partial')
  })
})

describe('deriveBackupCompanionStatus', () => {
  it('meldet ohne nachgewiesenes Backup nie „Alles in Ordnung“', () => {
    const { lamp } = deriveBackupSafetyTrafficLight({
      verifyDiagnosis: null,
      anyVerifying: false,
      hasRestorePreview: false,
      hasRealBackupVerification: false,
      sawSudoRequired: false,
    })
    for (const job of [null, { status: 'success' }, { status: 'running' }]) {
      expect(deriveBackupCompanionStatus(job, lamp)).toBe('warning')
    }
  })

  it('übernimmt den schlechteren Wert aus Job und Ampel', () => {
    expect(deriveBackupCompanionStatus({ status: 'success' }, 'red')).toBe('danger')
    expect(deriveBackupCompanionStatus({ status: 'failed' }, 'green')).toBe('danger')
    expect(deriveBackupCompanionStatus({ status: 'success', warning: 'x' }, 'green')).toBe('warning')
    expect(deriveBackupCompanionStatus({ status: 'running' }, 'green')).toBe('info')
    expect(deriveBackupCompanionStatus({ status: 'success' }, 'green')).toBe('success')
  })
})
