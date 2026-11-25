import { version } from '../../../package.json';
import { t, useLang } from '../ui/useLang';

export default function AboutCard() {
  const lang = useLang();
  return (
    <section className="card stack-sm settings-section" aria-labelledby="about-title" id="about">
      <h2 id="about-title" className="card-title" style={{ marginBottom: 0 }}>{t(lang, 'About', 'เกี่ยวกับ')}</h2>
      <dl className="kv">
        <div><dt>{t(lang, 'App', 'แอป')}</dt><dd>Kcal Buddy</dd></div>
        <div><dt>{t(lang, 'Version', 'เวอร์ชัน')}</dt><dd>{version}</dd></div>
      </dl>
      <p className="text-sm">{t(lang, 'Calorie and nutrition numbers are estimates, not medical advice. If you have a health condition, please talk to a doctor or dietitian.', 'ตัวเลขแคลอรีและสารอาหารเป็นค่าประมาณ ไม่ใช่คำแนะนำทางการแพทย์ ถ้ามีโรคประจำตัวควรปรึกษาแพทย์หรือนักกำหนดอาหาร')}</p>
      <p className="text-sm muted">{t(lang, 'Meal photos are analyzed by Google Gemini through your own server and are not stored. Your meals, weight and profile live only on this device.', 'รูปอาหารถูกวิเคราะห์โดย Google Gemini ผ่านเซิร์ฟเวอร์ของคุณเอง และไม่ถูกเก็บไว้ ข้อมูลมื้ออาหาร น้ำหนัก และโปรไฟล์อยู่ในเครื่องนี้เท่านั้น')}</p>
    </section>
  );
}
