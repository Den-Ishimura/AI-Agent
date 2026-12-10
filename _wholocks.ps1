$path = (Resolve-Path "dist\win-unpacked\resources\app.asar").Path
Add-Type -TypeDefinition @"
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
public static class RM {
  [StructLayout(LayoutKind.Sequential)] public struct RM_UNIQUE_PROCESS { public int dwProcessId; public System.Runtime.InteropServices.ComTypes.FILETIME ProcessStartTime; }
  [StructLayout(LayoutKind.Sequential, CharSet=CharSet.Unicode)] public struct RM_PROCESS_INFO {
    public RM_UNIQUE_PROCESS Process;
    [MarshalAs(UnmanagedType.ByValTStr, SizeConst=256)] public string strAppName;
    [MarshalAs(UnmanagedType.ByValTStr, SizeConst=64)] public string strServiceShortName;
    public int ApplicationType; public uint AppStatus; public uint TSSessionId; [MarshalAs(UnmanagedType.Bool)] public bool bRestartable;
  }
  [DllImport("rstrtmgr.dll", CharSet=CharSet.Unicode)] public static extern int RmStartSession(out uint pSessionHandle, int dwSessionFlags, string strSessionKey);
  [DllImport("rstrtmgr.dll")] public static extern int RmEndSession(uint pSessionHandle);
  [DllImport("rstrtmgr.dll", CharSet=CharSet.Unicode)] public static extern int RmRegisterResources(uint pSessionHandle, uint nFiles, string[] rgsFilenames, uint nApplications, RM_UNIQUE_PROCESS[] rgApplications, uint nServices, string[] rgsServiceNames);
  [DllImport("rstrtmgr.dll")] public static extern int RmGetList(uint dwSessionHandle, out uint pnProcInfoNeeded, ref uint pnProcInfo, [In, Out] RM_PROCESS_INFO[] rgAffectedApps, ref uint lpdwRebootReasons);
  public static List<string> Who(string path) {
    uint handle; string key = Guid.NewGuid().ToString();
    var res = new List<string>();
    if (RmStartSession(out handle, 0, key) != 0) return res;
    try {
      string[] files = new string[] { path };
      if (RmRegisterResources(handle, 1, files, 0, null, 0, null) != 0) return res;
      uint needed = 0, count = 0, reasons = 0;
      int rc = RmGetList(handle, out needed, ref count, null, ref reasons);
      if (needed == 0) return res;
      var arr = new RM_PROCESS_INFO[needed]; count = needed;
      rc = RmGetList(handle, out needed, ref count, arr, ref reasons);
      if (rc == 0) for (int i=0;i<count;i++) res.Add(arr[i].Process.dwProcessId + " :: " + arr[i].strAppName);
    } finally { RmEndSession(handle); }
    return res;
  }
}
"@
$who = [RM]::Who($path)
if ($who.Count -eq 0) { Write-Output "No locking process found (transient AV/indexer lock)." }
else { $who | ForEach-Object { Write-Output "LOCKED BY: $_" } }
