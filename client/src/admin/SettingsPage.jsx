import { useEffect, useRef, useState } from 'react';
import { CheckCircle2 } from 'lucide-react';

export default function SettingsPage({ settings, setSettings, run, upload, uploading }) {
  const [saved, setSaved] = useState(false);
  const savedTimer = useRef(null);
  const desktopImages = settings.sliderImages || [];
  const mobileImages = settings.mobileSliderImages || [];
  useEffect(() => () => window.clearTimeout(savedTimer.current), []);

  const handleLogoUpload = async (event) => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    const url = await upload(file);
    if (url) setSettings((current) => ({ ...current, logo: url }));
    input.value = '';
  };
  const handleBannerUpload = async (event, device, index = -1) => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    const url = await upload(file);
    if (url) {
      const key = device === 'desktop' ? 'sliderImages' : 'mobileSliderImages';
      setSettings((current) => {
        const images = [...(current[key] || [])];
        if (index < 0) images.push(url);
        else {
          while (images.length <= index) images.push('');
          images[index] = url;
        }
        return { ...current, [key]: images };
      });
    }
    input.value = '';
  };
  const removeBanner = (index) => setSettings((current) => ({
    ...current,
    sliderImages: (current.sliderImages || []).filter((_, imageIndex) => imageIndex !== index),
    mobileSliderImages: (current.mobileSliderImages || []).filter((_, imageIndex) => imageIndex !== index)
  }));
  const saveSettings = async (event) => {
    event.preventDefault();
    setSaved(false);
    const form = event.currentTarget;
    const didSave = await run('/admin/settings', 'PATCH', {
      ...Object.fromEntries(new FormData(form)),
      sliderImages: desktopImages,
      mobileSliderImages: mobileImages
    });
    if (didSave) {
      setSaved(true);
      window.clearTimeout(savedTimer.current);
      savedTimer.current = window.setTimeout(() => setSaved(false), 3500);
    }
  };

  return (<>
    <div className="settings-page-heading"><div><h1>Storefront settings</h1><p>Manage your brand, contact details, and responsive home banners.</p></div></div>
    <form className="panel settings-form" onSubmit={saveSettings}>
      <section className="settings-section">
        <h2>Restaurant identity</h2>
        <label>Logo image URL<input name="logo" type="url" value={settings.logo} onChange={(e) => setSettings((current) => ({ ...current, logo: e.target.value }))} placeholder="https://example.com/logo.png" /></label>
        <label>Upload logo<input type="file" accept="image/*" disabled={uploading} onChange={handleLogoUpload} /></label>
        {settings.logo && <img className="logo-preview" src={settings.logo} alt="Current restaurant logo" />}
      </section>

      <section className="settings-section">
        <h2>Contact details</h2>
        <div className="settings-field-grid">
          <label>Header phone<input name="headerPhone" value={settings.headerPhone} onChange={(e) => setSettings((current) => ({ ...current, headerPhone: e.target.value }))} pattern="[6-9][0-9]{9}" inputMode="numeric" /></label>
          <label>Footer phone<input name="footerPhone" value={settings.footerPhone} onChange={(e) => setSettings((current) => ({ ...current, footerPhone: e.target.value }))} pattern="[6-9][0-9]{9}" inputMode="numeric" /></label>
          <label>Footer email<input name="footerEmail" type="email" value={settings.footerEmail} onChange={(e) => setSettings((current) => ({ ...current, footerEmail: e.target.value }))} /></label>
          <label className="settings-field-wide">Footer address<input name="footerAddress" value={settings.footerAddress} onChange={(e) => setSettings((current) => ({ ...current, footerAddress: e.target.value }))} maxLength="200" /></label>
        </div>
      </section>

      <section className="settings-section slider-settings">
        <h2>Home slider images</h2>
        <p>For each slide, add a laptop/desktop image and an optional mobile image. If a mobile image is not added, the desktop image is used. Up to 5 slides.</p>
        <label className="banner-add-control">Add laptop / desktop slide<input type="file" accept="image/*" disabled={uploading || desktopImages.length >= 5} onChange={(event) => handleBannerUpload(event, 'desktop')} /></label>
        <div className="slider-preview-list">{desktopImages.map((image, index) => <figure className="slider-preview-card" key={`${image}-${index}`}>
          <div className="slider-preview-pair">
            <div><small>Desktop image</small><img src={image} alt={`Desktop home banner ${index + 1}`} /></div>
            <div><small>Mobile image</small>{mobileImages[index] ? <img src={mobileImages[index]} alt={`Mobile home banner ${index + 1}`} /> : <div className="slider-mobile-fallback">Uses desktop image</div>}</div>
          </div>
          <div className="slider-image-uploads">
            <label>Replace desktop image<input type="file" accept="image/*" disabled={uploading} onChange={(event) => handleBannerUpload(event, 'desktop', index)} /></label>
            <label>Upload / replace mobile image<input type="file" accept="image/*" disabled={uploading} onChange={(event) => handleBannerUpload(event, 'mobile', index)} /></label>
          </div>
          <button type="button" className="chip danger-action" onClick={() => removeBanner(index)}>Remove slide</button>
        </figure>)}</div>
      </section>

      <div className="settings-save-row">
        <button className="btn" disabled={uploading}>{uploading ? 'Uploading…' : 'Save storefront settings'}</button>
        {uploading && <span className="settings-save-hint">Wait for uploads to finish before saving.</span>}
      </div>
    </form>
    {saved && <div className="save-toast" role="status" aria-live="polite"><CheckCircle2 size={19} />Saved successfully</div>}
  </>);
}
