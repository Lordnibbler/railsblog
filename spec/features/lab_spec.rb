require 'features_helper'

describe '/lab' do
  it 'presents the Creative Engineering Lab and its first experiment' do
    visit lab_path

    expect(page).to have_title('Creative Engineering Lab - Ben Radler')
    expect(page).to have_css('.lab-page')
    expect(page).to have_content(/Ideas you can\s*step inside\./)
    expect(page).to have_css('[data-rides-simulation]')
    expect(page).to have_css('canvas[data-rides-canvas]')
    expect(page).to have_css('[data-rides-tiles]')
    expect(page).to have_link('OpenStreetMap', href: 'https://www.openstreetmap.org/copyright')
    expect(page).to have_css('[data-rides-preset]', count: 3)
    expect(page).to have_button('Intentional overload')
    expect(page).to have_button('Stop test', disabled: true)
    expect(page).to have_css('[data-service-load]')
    expect(page).to have_css('[data-rides-metric="cancellations"]')
    expect(page).to have_css('.service-load-row[data-service-key]', count: 8)
    expect(page).to have_css('.service-load-row[data-service-key="cancels"]')
    expect(page).to have_css('[data-composition-studio]')
    expect(page).to have_content('Guided analysis')
    expect(page).to have_no_content('Recompose')
    expect(page).to have_no_content('Trace the eye')
    expect(page).to have_css('[data-technique]', count: 24)
    expect(page).to have_css('[data-technique="perspective"]')
    expect(page).to have_css('[data-technique="motion_blur"]')
    expect(page).to have_css('[data-technique="low_high_angle"]')
    expect(page).to have_css('[data-composition-select]', maximum: 12)
    expect(page).to have_css(
      '[data-composition-stage] [data-composition-track] [data-composition-image]', visible: :all,
    )
    expect(page).to have_css('[data-composition-track] [data-composition-peek]', count: 2, visible: :all)
    expect(page).to have_css('[data-control-room]')
    expect(page).to have_css('.control-module', count: 5)
    expect(page).to have_css('[data-perf-navigation]')
    expect(page).to have_css('[data-perf-database]')
    expect(page).to have_css('[data-circleci-runs]')
    expect(page).to have_css('[data-new-relic-state]')
    expect(page).to have_css('[data-control-clock][data-release-created-at]')
    expect(page).to have_content('Catalog delivery telemetry')
    expect(page).to have_css('[data-pipeline-sync-age][data-last-sync]')
    expect(page).to have_css('.pipeline-flow li', count: 5)
    expect(page).to have_css('.pipeline-health > div', count: 2)
    expect(page).to have_no_content('Signal Garden')
    expect(page).to have_no_content('Element Fall')
    expect(page).to have_no_content('Life, Iterated')
    expect(page.body.index('Composition Studio')).to be < page.body.index('Simulated City')
    expect(page.body.index('Simulated City')).to be < page.body.index('Site Control Room')
  end

  it 'links to the lab from the desktop and mobile navigation' do
    visit root_path

    expect(page).to have_css("a[href='#{lab_path}']", text: /^lab$/i, count: 2, visible: :all)
  end

  it 'renders the simulated city controls and telemetry contract' do
    visit lab_path

    expect(page).to have_button('Run load test')
    expect(page).to have_button('Stop test', disabled: true)
    expect(page).to have_css('[data-rides-control="cancel"][min="0"][max="30"][value="8"]')
    expect(page).to have_css('[data-rides-metric="cancellations"]', text: '0')
    expect(page).to have_css('[data-rides-cancel-rate]', text: '0.0% of requests')
    expect(page.all('.service-load-row[data-service-key]').pluck(:'data-service-key')).to eq(
      %w[users pricing rides dispatch cancels payments notifications resources],
    )
    expect(page).to have_css('[data-service-key="cancels"] [data-service-rps]', text: '0')
    expect(page).to have_css('[data-service-key="resources"] [data-service-health]', text: 'Nominal')
  end

  context 'with Composition Studio navigation', :js do
    before do
      pixel = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7'
      2.times do |index|
        FlickrPhoto.create!(
          flickr_id: "studio-#{index}",
          display_position: index + 1,
          photo_data: { title: "Frame #{index}", photo_large: { url: "#{pixel}#frame-#{index}", width: 1, height: 1 } },
        )
      end
      visit lab_path
      find('[data-composition-image][src]')
    end

    it 'recovers after a release just outside the stage and only commits a fresh flick' do
      stage = find('[data-composition-stage]')
      page.execute_script("arguments[0].scrollIntoView({ block: 'center' })", stage)
      half_width = stage.native.rect.width.to_i / 2
      browser = page.driver.browser

      browser.action.move_to(stage.native, half_width - 3, 0).click_and_hold
             .move_by(6, 0, duration: 0).release.move_by(-45, 0).perform
      expect(page).to have_no_css('[data-composition-studio].is-swiping')

      browser.action.move_to(stage.native).click_and_hold
             .move_by(-40, 0, duration: 0.03).pause(duration: 0.25).release.perform
      expect(page).to have_no_css('[data-composition-studio].is-swiping')
      expect(page).to have_css('[data-composition-index]', exact_text: '01')

      browser.action.move_to(stage.native).click_and_hold.move_by(-40, 0, duration: 0.03).release.perform
      expect(page).to have_css('[data-composition-index]', exact_text: '02')
    end

    it 'never paints the previous photograph overlay onto the next frame' do
      FlickrPhoto.find_each.with_index do |photo, index|
        y = index.even? ? 18 : 82
        photo.update!(
          composition_analysis: {
            'summary' => "Reading #{index}",
            'techniques' => [
              {
                'key' => 'leading',
                'confidence' => 0.96,
                'title' => "Leading lines #{index}",
                'explanation' => "Frame #{index} leading lines.",
                'points' => [{ 'x' => 0, 'y' => y }, { 'x' => 50, 'y' => y }, { 'x' => 100, 'y' => y }],
              },
            ],
          },
        )
      end
      visit lab_path
      find('[data-composition-image][src]')
      expect(page).to have_css('.composition-overlay [data-overlay="leading"].is-active')

      page.execute_script(<<~JS)
        window.__compositionOverlayWatch = { firstPath: document.querySelector('[data-overlay="leading"] path').getAttribute('d'), firstSrc: document.querySelector('[data-composition-image]').currentSrc || document.querySelector('[data-composition-image]').src, seen: [] };
        const OriginalImage = window.Image;
        window.Image = function(...args) {
          const image = new OriginalImage(...args);
          const descriptor = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src');
          Object.defineProperty(image, 'src', {
            configurable: true,
            get() { return descriptor.get.call(image); },
            set(value) { window.setTimeout(() => descriptor.set.call(image, value), 350); },
          });
          return image;
        };
        window.Image.prototype = OriginalImage.prototype;
        const overlay = document.querySelector('.composition-overlay');
        const image = document.querySelector('[data-composition-image]');
        const started = performance.now();
        const tick = () => {
          const src = image.currentSrc || image.src;
          const opacity = Number(getComputedStyle(overlay).opacity);
          if (src !== window.__compositionOverlayWatch.firstSrc && opacity > 0.05) {
            window.__compositionOverlayWatch.seen.push({ src, path: document.querySelector('[data-overlay="leading"] path').getAttribute('d'), opacity });
          }
          if (performance.now() - started < 2200) requestAnimationFrame(tick);
          else window.Image = OriginalImage;
        };
        requestAnimationFrame(tick);
      JS

      find('[data-composition-next]').click
      expect(page).to have_css('[data-composition-index]', exact_text: '02')
      expect(page).to have_css('.composition-overlay [data-overlay="leading"].is-active', wait: 5)

      samples = page.evaluate_script('window.__compositionOverlayWatch')
      expect(samples['seen']).not_to be_empty
      samples['seen'].each do |sample|
        expect(sample['path']).not_to eq(samples['firstPath'])
      end
    end

    it 'keeps navigation available when the main image decode stalls' do
      page.execute_script(<<~JS)
        document.querySelector('[data-composition-image]').decode = () => new Promise(() => {});
      JS

      find('[data-composition-next]').click
      expect(page).to have_css('[data-composition-index]', exact_text: '02')
      expect(page).to have_no_css('[data-composition-studio].is-swiping')
      find('[data-composition-previous]').click
      expect(page).to have_css('[data-composition-index]', exact_text: '01')
    end
  end
end
