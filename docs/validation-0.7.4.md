# 0.7.4 archive validation

The desktop archive picker rejected 0.7.3 because the nested plugin manifest omitted interface.developerName. The 0.7.4 ZIP contains Chaosbrand Workshop in that field. Package validation checks the required field and exact spelling before and after compression. The first-use suite permits the original 0.7.3 manifest only in its rollback fixture.

SHA-256 for fuel-guard-0.7.4-windows.zip is 5480205a1d0a4da8e54c971ff9765c8d8baa4138d516fb46c1c0846b5672c4f7.

100 regression tests and 14 isolated Windows first-use tests passed, including CLI installation, archive inspection and 0.7.3 rollback. All 21 stress tests passed in ordinary Windows. The initial sandbox run passed 20 of 21. With 5,000 retained sessions and a slow refresh, 29 of 48 contenders reported lock or output timeouts in that run. Windows p95 was 2,074 ms with zero failures in the same case. The cause of the timing difference is unverified. No runtime or timeout changes were made.

Native UI acceptance and automatic delivery remain unverified. Recheck the archive picker before following the [live qualification checklist](validation-0.7.3.md#live-qualification-checklist--pending-authorization) using 0.7.4 and its checksum. Avoid activating duplicate hooks alongside 0.3.3.
