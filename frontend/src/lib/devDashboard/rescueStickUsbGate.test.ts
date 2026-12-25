import { describe, expect, it } from 'vitest'
import {
  buildRescueStickGateViewModel,
  loadRescueIsoUsbGateStatus,
  type RescueIsoUsbGateStatus,
} from './rescueStickUsbGate'

describe('rescueStickUsbGate', () => {
  it('reads older gate files with explicit ISO and USB fields', () => {
    const vm = buildRescueStickGateViewModel({
      iso_status: 'verified',
      iso_verified: true,
      uefi_boot_ready: true,
      usb_stick_written: 'no',
      windows_inspect_executable: false,
      blockers: [{ id: 'RESCUE_STICK_NOT_WRITTEN', severity: 'high', summary_de: '' }],
    })
    expect(vm.isoStatus).toBe('verified')
    expect(vm.isoVerified).toBe(true)
    expect(vm.uefiBootReady).toBe(true)
    expect(vm.usbWritten).toBe('no')
    expect(vm.windowsInspectExecutable).toBe(false)
    expect(vm.blockers).toEqual(['RESCUE_STICK_NOT_WRITTEN'])
  })

  it('reads current gate files and does not claim missing proofs', () => {
    const current: RescueIsoUsbGateStatus = { classification: 'usb_present', fat32_esp_usb_written: true }
    const vm = buildRescueStickGateViewModel(current)
    expect(vm.isoStatus).toBe('usb_present')
    expect(vm.usbWritten).toBe('yes')
    expect(vm.isoVerified).toBe(false)
    expect(vm.uefiBootReady).toBe(false)
    expect(buildRescueStickGateViewModel({ fat32_esp_usb_written: false }).usbWritten).toBe('no')
    expect(buildRescueStickGateViewModel({}).usbWritten).toBe('unknown')
  })

  it('shows a usable status for the checked-in gate file', () => {
    const status = loadRescueIsoUsbGateStatus()
    const vm = buildRescueStickGateViewModel(status)
    expect(vm.isoStatus).not.toBe('unknown')
    expect(vm.usbWritten).not.toBe('unknown')
    expect(vm.windowsInspectExecutable).toBe(status.windows_inspect_executable === true)
    expect(vm.blockers).toHaveLength(status.blockers?.length ?? 0)
  })
})
