using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Text.RegularExpressions;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace PotLuck
{
    /// <summary>
    /// The PotLuck window. It shows the business's own PotLuck web app (the
    /// link the owner made in Google) and remembers only that link.
    ///
    /// - The welcome screen (from apps/shared) is served at https://potluck.example/
    ///   (a made-up address that never reaches the internet).
    /// - Pages ask the app to do things by opening https://potluck.invalid/&lt;command&gt;:
    ///   connect, disconnect, reload.
    /// - Downloads (receipts, Excel) go to the Downloads folder, as in Edge.
    /// - Links outside PotLuck open in the normal browser.
    /// </summary>
    class MainForm : Form
    {
        const string WelcomeHost = "potluck.example";
        const string CommandHost = "potluck.invalid";
        const string WelcomeUrl = "https://" + WelcomeHost + "/welcome.html";
        const string OfflineUrl = WelcomeUrl + "?view=offline";
        static readonly Regex LinkPattern = new Regex(
            @"^https://script\.google\.com/(a/macros/[A-Za-z0-9.-]+/|macros/)s/[A-Za-z0-9_-]{20,}/exec$");
        static readonly Color Paper = Color.FromArgb(0xF5, 0xF6, 0xF8);

        readonly string home = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "PotLuck");
        readonly Dictionary<string, string> settings = new Dictionary<string, string>();
        WebView2 web;

        public MainForm()
        {
            Text = "PotLuck";
            BackColor = Paper;
            MinimumSize = new Size(420, 560);
            StartPosition = FormStartPosition.CenterScreen;
            Size = new Size(1280, 820);
            try { Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath); } catch { }

            Directory.CreateDirectory(home);
            LoadSettings();
            ApplySavedBounds();

            web = new WebView2 { Dock = DockStyle.Fill, DefaultBackgroundColor = Paper };
            Controls.Add(web);
            Load += async (s, e) => await Start();
            FormClosing += (s, e) => SaveBounds();
        }

        // ------------------------------------------------------------ start up
        async Task Start()
        {
            try
            {
                string loader = UnpackLoader();
                CoreWebView2Environment.SetLoaderDllFolderPath(loader);
                string welcome = UnpackWelcome();
                var env = await CoreWebView2Environment.CreateAsync(null, Path.Combine(home, "WebView2"));
                await web.EnsureCoreWebView2Async(env);
                CoreWebView2 w = web.CoreWebView2;
                w.Settings.UserAgent = w.Settings.UserAgent + " PotLuckApp/" + AppVersion() + " (windows)";
                w.Settings.AreDevToolsEnabled = false;
                w.Settings.IsStatusBarEnabled = false;
                w.Settings.AreBrowserAcceleratorKeysEnabled = true;
                w.SetVirtualHostNameToFolderMapping(WelcomeHost, welcome, CoreWebView2HostResourceAccessKind.Allow);
                w.NavigationStarting += OnNavigationStarting;
                w.NewWindowRequested += OnNewWindowRequested;
                w.NavigationCompleted += OnNavigationCompleted;
                w.DocumentTitleChanged += (s, e) => Text = "PotLuck";
                OpenSaved();
            }
            catch (WebView2RuntimeNotFoundException)
            {
                MessageBox.Show(this,
                    "PotLuck needs Microsoft Edge WebView2, which is part of Windows 10 and 11.\n\n" +
                    "Please run Windows Update, or install \"WebView2 Runtime\" from Microsoft for free, then open PotLuck again.",
                    "PotLuck", MessageBoxButtons.OK, MessageBoxIcon.Information);
                Close();
            }
            catch (Exception ex)
            {
                MessageBox.Show(this, "PotLuck couldn't start: " + ex.Message, "PotLuck", MessageBoxButtons.OK, MessageBoxIcon.Warning);
                Close();
            }
        }

        static string AppVersion()
        {
            Version v = Assembly.GetExecutingAssembly().GetName().Version;
            return v.Major + "." + v.Minor + "." + v.Build;
        }

        /// <summary>Unpacks WebView2Loader.dll for this computer (x64, x86 or ARM) once.</summary>
        string UnpackLoader()
        {
            string arch;
            switch (RuntimeInformation.ProcessArchitecture)
            {
                case Architecture.X86: arch = "x86"; break;
                case Architecture.Arm64: arch = "arm64"; break;
                default: arch = "x64"; break;
            }
            string dir = Path.Combine(home, "bin", AppVersion(), arch);
            Unpack("native/" + arch + "/WebView2Loader.dll", Path.Combine(dir, "WebView2Loader.dll"));
            return dir;
        }

        /// <summary>Unpacks the welcome screen files, fresh each start.</summary>
        string UnpackWelcome()
        {
            string dir = Path.Combine(home, "welcome");
            Directory.CreateDirectory(dir);
            foreach (string name in Assembly.GetExecutingAssembly().GetManifestResourceNames())
            {
                if (!name.StartsWith("welcome/")) continue;
                Unpack(name, Path.Combine(dir, name.Substring("welcome/".Length)), true);
            }
            return dir;
        }

        static void Unpack(string resource, string file, bool always = false)
        {
            if (!always && File.Exists(file)) return;
            Directory.CreateDirectory(Path.GetDirectoryName(file));
            using (Stream s = Assembly.GetExecutingAssembly().GetManifestResourceStream(resource))
            {
                if (s == null) throw new InvalidOperationException("Missing part: " + resource);
                using (FileStream f = File.Create(file)) s.CopyTo(f);
            }
        }

        // ------------------------------------------------------- the business link
        void OpenSaved()
        {
            string link;
            web.CoreWebView2.Navigate(settings.TryGetValue("link", out link) && LinkPattern.IsMatch(link) ? link : WelcomeUrl);
        }

        void Connect(string link, string hash)
        {
            if (link == null || !LinkPattern.IsMatch(link))
            {
                MessageBox.Show(this, "This link doesn't look like a PotLuck link.", "PotLuck");
                return;
            }
            settings["link"] = link;
            SaveSettings();
            web.CoreWebView2.Navigate(link + (string.IsNullOrEmpty(hash) ? "" : "#" + hash));
        }

        async void Disconnect()
        {
            settings.Remove("link");
            SaveSettings();
            try { await web.CoreWebView2.Profile.ClearBrowsingDataAsync(); } catch { }
            web.CoreWebView2.Navigate(WelcomeUrl);
        }

        void Command(Uri u)
        {
            Dictionary<string, string> q = ParseQuery(u.Query);
            string v;
            switch (u.AbsolutePath)
            {
                case "/connect":
                    string h;
                    Connect(q.TryGetValue("u", out v) ? v : null, q.TryGetValue("h", out h) ? h : null);
                    break;
                case "/disconnect": Disconnect(); break;
                case "/reload": OpenSaved(); break;
                case "/welcome": web.CoreWebView2.Navigate(WelcomeUrl); break;
            }
        }

        static Dictionary<string, string> ParseQuery(string query)
        {
            var d = new Dictionary<string, string>();
            foreach (string part in (query ?? "").TrimStart('?').Split('&'))
            {
                if (part.Length == 0) continue;
                int eq = part.IndexOf('=');
                string k = Uri.UnescapeDataString(eq < 0 ? part : part.Substring(0, eq));
                string val = eq < 0 ? "" : Uri.UnescapeDataString(part.Substring(eq + 1).Replace('+', ' '));
                d[k] = val;
            }
            return d;
        }

        // -------------------------------------------------------------- pages
        static bool IsPotLuckHost(string host)
        {
            return host == WelcomeHost || host == "script.google.com" || host.EndsWith(".googleusercontent.com");
        }

        void OnNavigationStarting(object sender, CoreWebView2NavigationStartingEventArgs e)
        {
            Uri u;
            if (!Uri.TryCreate(e.Uri, UriKind.Absolute, out u)) return;
            if (u.Host == CommandHost) { e.Cancel = true; Command(u); return; }
            if (u.Scheme == "https" && IsPotLuckHost(u.Host)) return;
            if (u.Scheme == "about" || u.Scheme == "blob" || u.Scheme == "data") return;
            e.Cancel = true;
            OpenOutside(u);
        }

        void OnNewWindowRequested(object sender, CoreWebView2NewWindowRequestedEventArgs e)
        {
            Uri u;
            if (!Uri.TryCreate(e.Uri, UriKind.Absolute, out u)) return;
            if (u.Scheme == "blob") return; // a receipt preview: let it open in its own window
            e.Handled = true;
            if (u.Host == CommandHost) Command(u);
            else OpenOutside(u);
        }

        void OnNavigationCompleted(object sender, CoreWebView2NavigationCompletedEventArgs e)
        {
            if (e.IsSuccess || e.WebErrorStatus == CoreWebView2WebErrorStatus.OperationCanceled) return;
            Uri u;
            if (Uri.TryCreate(web.CoreWebView2.Source, UriKind.Absolute, out u) && u.Host == WelcomeHost) return;
            web.CoreWebView2.Navigate(OfflineUrl);
        }

        void OpenOutside(Uri u)
        {
            string s = u.Scheme;
            if (s != "https" && s != "http" && s != "mailto" && s != "tel" && s != "whatsapp") return;
            try { Process.Start(new ProcessStartInfo(u.AbsoluteUri) { UseShellExecute = true }); }
            catch { MessageBox.Show(this, "Couldn't open " + u.Host + ".", "PotLuck"); }
        }

        // ----------------------------------------------------- settings file
        string SettingsFile { get { return Path.Combine(home, "settings.txt"); } }

        void LoadSettings()
        {
            try
            {
                if (!File.Exists(SettingsFile)) return;
                foreach (string line in File.ReadAllLines(SettingsFile))
                {
                    int eq = line.IndexOf('=');
                    if (eq > 0) settings[line.Substring(0, eq)] = line.Substring(eq + 1);
                }
            }
            catch { }
        }

        void SaveSettings()
        {
            try
            {
                var lines = new List<string>();
                foreach (var kv in settings) lines.Add(kv.Key + "=" + kv.Value.Replace("\r", "").Replace("\n", ""));
                File.WriteAllLines(SettingsFile, lines);
            }
            catch { }
        }

        void ApplySavedBounds()
        {
            string b;
            if (!settings.TryGetValue("bounds", out b)) return;
            string[] p = b.Split(',');
            int x, y, w, h;
            if (p.Length < 4 || !int.TryParse(p[0], out x) || !int.TryParse(p[1], out y) || !int.TryParse(p[2], out w) || !int.TryParse(p[3], out h)) return;
            var r = new Rectangle(x, y, w, h);
            if (!Screen.GetWorkingArea(r).IntersectsWith(r) || w < 420 || h < 400) return;
            StartPosition = FormStartPosition.Manual;
            Bounds = r;
            if (p.Length > 4 && p[4] == "max") WindowState = FormWindowState.Maximized;
        }

        void SaveBounds()
        {
            Rectangle r = WindowState == FormWindowState.Normal ? Bounds : RestoreBounds;
            settings["bounds"] = r.X + "," + r.Y + "," + r.Width + "," + r.Height + (WindowState == FormWindowState.Maximized ? ",max" : "");
            SaveSettings();
        }
    }
}
