# Keep the methods the PotLuck page calls (saving files).
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}
