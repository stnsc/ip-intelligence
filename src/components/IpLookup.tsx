import { useEffect, useState } from 'react'
import IpModal from './IpModal'
import worldMap from '../assets/world-map.png'
import { fetchIpData, fetchReverseDns } from '../services/ipLookup'
import type { IpData } from '../services/ipLookup'

type FraudTier = 'low' | 'medium' | 'high' | 'critical'

function getFraudTier(score: number): FraudTier {
  if (score <= 0.29) return 'low'
  if (score <= 0.59) return 'medium'
  if (score <= 0.79) return 'high'
  return 'critical'
}

function formatIpForDisplay(ip: string): string {
  const isIPv6 = ip.includes(':')
  const shouldShorten = isIPv6 && ip.length > 16

  if (!shouldShorten) return ip

  const prefixLength = 9
  const suffixLength = 9

  return `${ip.slice(0, prefixLength)}:...:${ip.slice(-suffixLength)}`
}

function formatSignalName(type: string): string {
  return type
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\b\w/g, character => character.toUpperCase())
}

function isValidIp(ip: string): boolean {
  const ipv4 = /^(?:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)$/
  const ipv6 = /^(([0-9a-fA-F]{1,4}:){7}[0-9a-fA-F]{1,4}|([0-9a-fA-F]{1,4}:){1,7}:|([0-9a-fA-F]{1,4}:){1,6}:[0-9a-fA-F]{1,4}|([0-9a-fA-F]{1,4}:){1,5}(:[0-9a-fA-F]{1,4}){1,2}|([0-9a-fA-F]{1,4}:){1,4}(:[0-9a-fA-F]{1,4}){1,3}|([0-9a-fA-F]{1,4}:){1,3}(:[0-9a-fA-F]{1,4}){1,4}|([0-9a-fA-F]{1,4}:){1,2}(:[0-9a-fA-F]{1,4}){1,5}|[0-9a-fA-F]{1,4}:((:[0-9a-fA-F]{1,4}){1,6})|:((:[0-9a-fA-F]{1,4}){1,7}|:)|fe80:(:[0-9a-fA-F]{0,4}){0,4}%[0-9a-zA-Z]{1,}|::(ffff(:0{1,4}){0,1}:){0,1}((25[0-5]|(2[0-4]|1{0,1}[0-9]){0,1}[0-9])\.){3,3}(25[0-5]|(2[0-4]|1{0,1}[0-9]){0,1}[0-9])|([0-9a-fA-F]{1,4}:){1,4}:((25[0-5]|(2[0-4]|1{0,1}[0-9]){0,1}[0-9])\.){3,3}(25[0-5]|(2[0-4]|1{0,1}[0-9]){0,1}[0-9]))$/
  return ipv4.test(ip) || ipv6.test(ip)
}

function supportsWebGl(): boolean {
  try {
    const canvas = document.createElement('canvas')
    return Boolean(canvas.getContext('webgl2') || canvas.getContext('webgl'))
  } catch {
    return false
  }
}

const initialIpData: IpData = {
  ip: 'Press [SPACE]',
  verdict: '',
  score: 0,
  confidence: 0,
  isVpn: false,
  isProxy: false,
  vpnProvider: null,
  asn: 'N/A',
  org: 'N/A',
  isp: 'N/A',
  country: 'N/A',
  countryCode: 'N/A',
  city: 'N/A',
  lat: 0,
  lon: 0,
  type: 'N/A',
  signals: [],
  requestId: 'N/A'
}

function IpLookup() {
  const infoTabs = [
    { id: 'summary', label: 'Summary' },
    { id: 'network-location', label: 'Network & Location' },
    { id: 'location-map', label: 'Location Map' },
    { id: 'vpn-risk', label: 'VPN & Risk' },
    { id: 'signals-request', label: 'Signals & Request' }
  ] as const
  const [activeInfoTab, setActiveInfoTab] = useState<(typeof infoTabs)[number]['id']>('summary')
  const [ipAddress, setIpAddress] = useState(initialIpData.ip)
  const [modalOpen, setModalOpen] = useState(false)
  const [ipData, setIpData] = useState<IpData>(initialIpData)
  const [loading, setLoading] = useState(false)
  const [ipIsValid, setIpIsValid] = useState(true)
  const [reverseDns, setReverseDns] = useState<string | null>(null)
  const [lookupError, setLookupError] = useState<string | null>(null)
  const [showMapFallback, setShowMapFallback] = useState(() => !supportsWebGl())

  const fraudScore = ipData.score
  const tier = getFraudTier(fraudScore)

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target
      const isInteractive = target instanceof HTMLElement &&
        (target.isContentEditable || Boolean(target.closest('input, textarea, select, button, a')))

      if (event.code === 'Space' && !modalOpen && !loading && !isInteractive) {
        event.preventDefault()
        setModalOpen(true)
      } else if (event.code === 'Escape' && modalOpen) {
        setModalOpen(false)
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [modalOpen, loading])

  const handleIpSubmit = async (ip: string) => {
    const trimmedIp = ip.trim()

    if (!isValidIp(trimmedIp)) {
      setIpAddress(trimmedIp)
      setIpIsValid(false)
      setLoading(false)
      setLookupError('Enter a valid IPv4 or IPv6 address.')
      return
    }

    setIpIsValid(true)
    setLookupError(null)
    setReverseDns(null)
    setIpAddress(trimmedIp)
    setShowMapFallback(!supportsWebGl())
    setLoading(true)

    try {
      const [data, hostname] = await Promise.all([
        fetchIpData(trimmedIp),
        fetchReverseDns(trimmedIp).catch(() => null)
      ])
      setIpData(data)
      setIpAddress(data.ip)
      setReverseDns(hostname)
    } catch (error) {
      console.error(error)
      setLookupError('The lookup could not be completed. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  const formatValue = (value: unknown) => {
    if (value === null || value === undefined || value === '') return 'N/A'
    if (typeof value === 'boolean') return value ? 'Yes' : 'No'
    return String(value)
  }

  const matchedSignals = ipData.signals.filter(signal => signal.matched).length
  const totalSignals = ipData.signals.length

  const hasCoordinates = ipData.lat !== 0 || ipData.lon !== 0
  const mapLatitude = Math.max(-85.05112878, Math.min(85.05112878, ipData.lat))
  const mapMarkerX = ((ipData.lon + 180) / 360) * 100
  const mercatorY = (1 - Math.asinh(Math.tan(mapLatitude * Math.PI / 180)) / Math.PI) * 50
  // The Wikimedia PNG is square, with the Mercator map inset vertically.
  const mapMarkerY = 16 + mercatorY * 0.86
  const lonMin = ipData.lon - 0.01
  const latMin = ipData.lat - 0.01
  const lonMax = ipData.lon + 0.01
  const latMax = ipData.lat + 0.01
  const mapSrc = `https://www.openstreetmap.org/export/embed.html?bbox=${lonMin}%2C${latMin}%2C${lonMax}%2C${latMax}&layer=mapnik&marker=${ipData.lat}%2C${ipData.lon}`
  const detailedMapUrl = `https://www.openstreetmap.org/?mlat=${encodeURIComponent(String(ipData.lat))}&mlon=${encodeURIComponent(String(ipData.lon))}#map=12/${encodeURIComponent(String(ipData.lat))}/${encodeURIComponent(String(ipData.lon))}`

  const renderLocationMap = () => (
    <>
      {hasCoordinates ? (
        <>
          {showMapFallback ? (
            <div
              className="coordinate-map"
              role="img"
              aria-label={`${ipData.isVpn ? 'VPN exit' : 'IP'} location at latitude ${ipData.lat}, longitude ${ipData.lon}`}
            >
              <img className="world-map" src={worldMap} alt="" />
              <span
                className="map-marker"
                style={{ left: `${mapMarkerX}%`, top: `${mapMarkerY}%` }}
                aria-hidden="true"
              />
              <span className="map-coordinate-label">{ipData.lat.toFixed(4)}, {ipData.lon.toFixed(4)}</span>
            </div>
          ) : (
            <iframe
              key={mapSrc}
              title={ipData.isVpn ? 'VPN exit IP location map' : 'IP location map'}
              className="map-embed"
              src={mapSrc}
              loading="lazy"
              onError={() => setShowMapFallback(true)}
            />
          )}
          <div className="map-actions">
            <button
              type="button"
              className="map-toggle"
              onClick={() => setShowMapFallback(current => !current)}
            >
              {showMapFallback ? 'Try interactive map' : 'Use lightweight map'}
            </button>
            <a className="detailed-map-link" href={detailedMapUrl} target="_blank" rel="noopener noreferrer">
              Open detailed map <span aria-hidden="true">↗</span>
            </a>
          </div>
          {ipData.isVpn && (
            <p className="location-note">
              This is the approximate location of the VPN exit server, not the user’s original location.
            </p>
          )}
        </>
      ) : (
        <p className="map-placeholder">Enter an IP address to see its location on the map.</p>
      )}
    </>
  )

  return (
    <>
      <section className="foreground-element" aria-label="IP lookup">
          <button
            type="button"
            className={`box ip-display ${ipIsValid ? '' : 'invalid'}`}
            onClick={() => setModalOpen(true)}
            onPointerMove={event => {
              if (event.pointerType !== 'mouse') return

              const bounds = event.currentTarget.getBoundingClientRect()
              const horizontalPosition = (event.clientX - bounds.left) / bounds.width - 0.5
              const verticalPosition = (event.clientY - bounds.top) / bounds.height - 0.5
              event.currentTarget.style.setProperty('--ip-tilt-x', `${verticalPosition * -6}deg`)
              event.currentTarget.style.setProperty('--ip-tilt-y', `${horizontalPosition * 6}deg`)
            }}
            onPointerLeave={event => {
              event.currentTarget.style.removeProperty('--ip-tilt-x')
              event.currentTarget.style.removeProperty('--ip-tilt-y')
            }}
            disabled={loading}
            aria-label="Enter an IP address"
          >
            <span id="ip-address-text">{ipData.isVpn ? 'VPN Exit IP:' : 'IP Address:'}</span>
            <span id="ip-address-value" className="font-xanh-mono">{formatIpForDisplay(ipAddress)}</span>
          </button>
          {lookupError && <p className="lookup-error" role="alert">{lookupError}</p>}

          <div className={`fraud-score-container ${tier}`}>
            <div className="fraud-score">
              <p id="fraud-score-text">Risk Score:</p>
              <p id="fraud-score-value">{Math.round(fraudScore * 100)}%</p>
            </div>
          </div>

          <div className="info-boxes-container">
            <div className="info-tabs-box">
              <div className="info-tabs" role="tablist" aria-label="IP information">
                {infoTabs.map(tab => (
                  <button
                    key={tab.id}
                    id={`info-tab-${tab.id}`}
                    type="button"
                    role="tab"
                    aria-selected={activeInfoTab === tab.id}
                    aria-controls="info-panel"
                    tabIndex={activeInfoTab === tab.id ? 0 : -1}
                    className={`info-tab ${activeInfoTab === tab.id ? 'active' : ''}`}
                    onClick={() => setActiveInfoTab(tab.id)}
                    onPointerMove={event => {
                      if (event.pointerType !== 'mouse') return

                      const bounds = event.currentTarget.getBoundingClientRect()
                      const horizontalPosition = (event.clientX - bounds.left) / bounds.width - 0.5
                      const verticalPosition = (event.clientY - bounds.top) / bounds.height - 0.5
                      event.currentTarget.style.setProperty('--tab-tilt-x', `${verticalPosition * -18}deg`)
                      event.currentTarget.style.setProperty('--tab-tilt-y', `${horizontalPosition * 18}deg`)
                    }}
                    onPointerLeave={event => {
                      event.currentTarget.style.removeProperty('--tab-tilt-x')
                      event.currentTarget.style.removeProperty('--tab-tilt-y')
                    }}
                    onKeyDown={event => {
                      const currentIndex = infoTabs.findIndex(item => item.id === tab.id)
                      let nextIndex = currentIndex
                      if (event.key === 'ArrowRight') nextIndex = (currentIndex + 1) % infoTabs.length
                      else if (event.key === 'ArrowLeft') nextIndex = (currentIndex - 1 + infoTabs.length) % infoTabs.length
                      else if (event.key === 'Home') nextIndex = 0
                      else if (event.key === 'End') nextIndex = infoTabs.length - 1
                      else return

                      event.preventDefault()
                      const nextTab = infoTabs[nextIndex]
                      setActiveInfoTab(nextTab.id)
                      document.getElementById(`info-tab-${nextTab.id}`)?.focus()
                    }}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="box info-box info-tab-content">
                <section
                  id="info-panel"
                  className="info-tab-panel"
                  role="tabpanel"
                  aria-labelledby={`info-tab-${activeInfoTab}`}
                  tabIndex={0}
                >
                {activeInfoTab === 'summary' && (
                  <>
                    <div className="info-sections summary-content">
                      <div className="info-section">
                        <div className="info-row"><span>ISP</span><span>{ipData.isp}</span></div>
                        <div className="summary-country-line">
                          <div className="info-row"><span>Country</span><span>{ipData.country}</span></div>
                          <div className="info-row"><span>Country Code</span><span>{ipData.countryCode}</span></div>
                        </div>
                        <div className="info-row"><span>City</span><span>{ipData.city}</span></div>
                        <div className="info-row"><span>Type</span><span>{ipData.type}</span></div>
                        <div className="info-row"><span>VPN Verdict</span><span>{ipData.verdict || 'N/A'}</span></div>
                      </div>
                      <div className="summary-map">
                        <h3 className="info-subtitle">{ipData.isVpn ? 'VPN Exit Location' : 'Location Map'}</h3>
                        {renderLocationMap()}
                      </div>
                    </div>
                  </>
                )}

                {activeInfoTab === 'network-location' && (
                  <>
                    <div className="info-sections">
                      <div className="info-section">
                        <div className="info-row"><span>ASN</span><span>{ipData.asn}</span></div>
                        <div className="info-row"><span>Organization</span><span>{ipData.org}</span></div>
                        <div className="info-row"><span>ISP</span><span>{ipData.isp}</span></div>
                        <div className="info-row"><span>Reverse DNS</span><span>{reverseDns || 'No PTR record'}</span></div>
                        <div className="info-row"><span>Country</span><span>{ipData.country}</span></div>
                        <div className="info-row"><span>Country Code</span><span>{ipData.countryCode}</span></div>
                        <div className="info-row"><span>City</span><span>{ipData.city}</span></div>
                        <div className="info-row"><span>Coordinates</span><span>{`${ipData.lat}, ${ipData.lon}`}</span></div>
                        <div className="info-row"><span>Type</span><span>{ipData.type}</span></div>
                      </div>
                    </div>
                  </>
                )}

                {activeInfoTab === 'location-map' && (
                  <>
                    {renderLocationMap()}
                  </>
                )}

                {activeInfoTab === 'vpn-risk' && (
                  <>
                    <div className="info-sections">
                      <div className="info-section">
                        <div className="info-row"><span>Verdict</span><span>{ipData.verdict || 'N/A'}</span></div>
                        <div className="info-row"><span>Score</span><span>{Math.round(ipData.score * 100)}%</span></div>
                        <div className="info-row"><span>Confidence</span><span>{Math.round(ipData.confidence * 100)}%</span></div>
                        <div className="info-row"><span>VPN</span><span>{formatValue(ipData.isVpn)}</span></div>
                        <div className="info-row"><span>Proxy</span><span>{formatValue(ipData.isProxy)}</span></div>
                        <div className="info-row"><span>VPN Provider</span><span>{formatValue(ipData.vpnProvider)}</span></div>
                        {ipData.isVpn && <div className="info-row"><span>Exit IP</span><span>{formatIpForDisplay(ipData.ip)}</span></div>}
                      </div>
                    </div>
                  </>
                )}

                {activeInfoTab === 'signals-request' && (
                  <>
                    <div className="info-sections">
                      <div className="info-section">
                        <div className="info-row"><span>Request ID</span><span>{ipData.requestId}</span></div>
                        <div className="info-row"><span>Matched Signals</span><span>{matchedSignals} / {totalSignals}</span></div>
                        {ipData.signals.map((signal, index) => (
                          <div className={`signal-item ${signal.matched ? 'matched' : 'not-matched'}`} key={`${signal.type}-${index}`}>
                            <div className="signal-header">
                              <span className="signal-name">{formatSignalName(signal.type)}</span>
                              <span className="signal-status">{signal.matched ? 'Matched' : 'Not matched'}</span>
                            </div>
                            <p className="signal-detail">
                              {signal.detail || (signal.matched
                                ? 'This signal contributed to the risk assessment.'
                                : 'This signal did not contribute to the risk assessment.')}
                            </p>
                            <span className="signal-weight">Weight: {signal.weight}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </>
                )}
                </section>
              </div>
            </div>
          </div>
          <p className="lookup-source ip-source">
            Source: <a href="https://iplogs.com/" target="_blank" rel="noopener noreferrer">IPLogs</a> for IP intelligence.
            {' '}Reverse DNS: <a href="https://developers.google.com/speed/public-dns/docs/doh/json" target="_blank" rel="noopener noreferrer">Google Public DNS</a>.
            {' '}Maps: <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a>.
          </p>
      </section>

      {loading && (
        <div className="loading-overlay">
          <div className="loading-modal">
            <div className="loading-spinner"></div>
            <p className="loading-text">Looking up IP...</p>
          </div>
        </div>
      )}

      <IpModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        onSubmit={handleIpSubmit}
      />
    </>
  )
}

export default IpLookup
