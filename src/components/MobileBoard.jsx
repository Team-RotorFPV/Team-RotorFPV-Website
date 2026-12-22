import React from 'react';
import { FaLinkedin, FaGithub } from 'react-icons/fa';
import ShinyText from './ShinyText';
import YearWheel from './YearWheel';
import { cloudinaryWidth } from '../lib/cloudinary';
import './MobileBoard.css';

const Member = ({ member }) => (
  <li className="m-glass">
    <div className="mboard-photo">
      {member.image && <img src={cloudinaryWidth(member.image, 500)} alt="" loading="lazy" decoding="async" />}
    </div>
    <div className="mboard-text">
      <h3 className="member-name-text">{member.name}</h3>
      <p className="member-role-text">{member.role}</p>
      {member.jobTitle && <p className="member-job-title">{member.jobTitle}</p>}
      {(member.linkedin || member.github) && (
        <div className="mboard-links">
          {member.linkedin && (
            <a href={member.linkedin} target="_blank" rel="noreferrer" aria-label={`${member.name} on LinkedIn`}><FaLinkedin size={22} /></a>
          )}
          {member.github && (
            <a href={member.github} target="_blank" rel="noreferrer" aria-label={`${member.name} on GitHub`}><FaGithub size={22} /></a>
          )}
        </div>
      )}
    </div>
  </li>
);

/**
 * Phone board: glass member cards two across. In a group with an odd number of
 * people the first card takes a full row, photo beside name, so nobody is left
 * on their own at the end.
 */
const MobileBoard = ({ years, activeYear, onSelectYear, formatYear, groups, seniorCorePhoto }) => (
  <div className="mboard">
    {/* A non-breaking hyphen keeps "2025-2026" on one line. */}
    <h1 className="m-title">
      <ShinyText text={`Meet Our ${formatYear(activeYear).replace('-', '\u2011')} Board`} speed={3} />
    </h1>
    <YearWheel years={years} active={activeYear} onSelect={onSelectYear} format={formatYear} />
    {groups.filter((group) => group.members.length > 0).map((group) => (
      <section key={group.title}>
        <h2 className="section-heading">{group.title}</h2>
        <ul className={group.members.length % 2 ? 'mboard-odd' : ''}>
          {group.members.map((member) => <Member key={member.id} member={member} />)}
        </ul>
      </section>
    ))}
    {seniorCorePhoto && (
      <section>
        <h2 className="section-heading">Senior Core</h2>
        <img className="mboard-core" src={cloudinaryWidth(seniorCorePhoto, 900)} alt="The senior core members together" loading="lazy" decoding="async" />
      </section>
    )}
  </div>
);

export default MobileBoard;
