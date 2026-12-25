"""probe_fat_volume_label darf ohne fatlabel/dosfslabel nicht abstürzen."""

from __future__ import annotations

import subprocess
from unittest import mock

from core import rescue_fat32_esp_usb_verify as verify


def test_missing_label_tools_fall_back_to_lsblk() -> None:
    with (
        mock.patch("core.storage_facade.get_device_label", return_value=""),
        mock.patch.object(verify, "_run", side_effect=FileNotFoundError("fatlabel")),
        mock.patch.object(verify, "lsblk_field", return_value="SETUPHELFER"),
    ):
        assert verify.probe_fat_volume_label("/dev/sdz1") == "SETUPHELFER"


def test_second_tool_is_used_when_first_is_missing() -> None:
    def fake_run(cmd, *, runner=None, timeout=30):
        if "dosfslabel" not in cmd:
            raise FileNotFoundError(cmd[0])
        return subprocess.CompletedProcess(cmd, 0, stdout="SETUPHELFER\n", stderr="")

    with (
        mock.patch("core.storage_facade.get_device_label", return_value=""),
        mock.patch.object(verify, "_run", side_effect=fake_run),
        mock.patch.object(verify, "lsblk_field", return_value=""),
    ):
        assert verify.probe_fat_volume_label("/dev/sdz1") == "SETUPHELFER"
